import { prisma } from "../../../lib/db.server";

type FeeType = "fixed" | "percent";

function cents(value: { toString(): string } | string | number): number {
  const raw = typeof value === "object" ? value.toString() : String(value);
  if (!/^\\d+(\\.\\d{1,2})?$/.test(raw)) throw new Error("Nominal tidak valid.");
  const [whole, fraction = ""] = raw.split(".");
  return Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
}
const money = (value: number) => (value / 100).toFixed(2);

export function calculateLateFee(input: { principalOutstanding: number; feeType: FeeType; feeValue: number }): number {
  if (!Number.isFinite(input.principalOutstanding) || input.principalOutstanding <= 0 || !Number.isFinite(input.feeValue) || input.feeValue <= 0) return 0;
  if (input.feeType === "fixed") return Math.round(input.feeValue * 100);
  if (input.feeType === "percent") return Math.round(input.principalOutstanding * input.feeValue * 100);
  throw new Error("Jenis denda tidak didukung.");
}

function dateOnly(value: Date) { return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())); }
function addDays(value: Date, days: number) { const d = dateOnly(value); d.setUTCDate(d.getUTCDate() + days); return d; }

export async function assessLateFees(asOf = new Date()) {
  const assessmentDate = dateOnly(asOf);
  const candidates = await prisma.invoice.findMany({
    where: { status: { in: ["unpaid", "partial", "overdue"] }, dueDate: { lte: assessmentDate } },
    select: { id: true }, orderBy: { dueDate: "asc" },
  });
  let assessedCount = 0; let skippedCount = 0;
  const errors: Array<{ invoiceId: string; message: string }> = [];
  for (const candidate of candidates) {
    try {
      const result = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "invoices" WHERE "id" = ${candidate.id}::uuid FOR UPDATE`;
        const invoice = await tx.invoice.findUnique({ where: { id: candidate.id }, include: { rental: { include: { property: { include: { settings: true } } } } } });
        if (!invoice || !["unpaid", "partial", "overdue"].includes(invoice.status)) return false;
        if (await tx.invoicePenalty.findUnique({ where: { invoiceId: invoice.id } })) return false;
        const settings = invoice.rental.property.settings;
        const grace = settings?.gracePeriodDays ?? 3;
        const feeType = (settings?.lateFeeType ?? "fixed") as FeeType;
        const feeValue = Number((settings?.lateFeeValue ?? 0).toString());
        if (assessmentDate <= addDays(invoice.dueDate, grace)) return false;
        const principal = Math.max(0, cents(invoice.subtotal) - cents(invoice.discountAmount) - cents(invoice.paidAmount));
        if (principal <= 0) return false;
        const amountCents = calculateLateFee({ principalOutstanding: principal / 100, feeType, feeValue });
        if (amountCents <= 0) return false;
        const amount = money(amountCents);
        await tx.invoicePenalty.create({ data: { invoiceId: invoice.id, idempotencyKey: "late-fee:" + invoice.id, amount, principalOutstanding: money(principal), feeType, feeValue: money(Math.round(feeValue * 100)), gracePeriodDays: grace, dueDate: invoice.dueDate, assessedAt: asOf } });
        await tx.invoice.update({ where: { id: invoice.id }, data: { penaltyAmount: { increment: amount }, totalAmount: { increment: amount }, status: "overdue" } });
        await tx.activityLog.create({ data: { organizationId: invoice.rental.organizationId, action: "billing.late_fee.assessed", entityType: "Invoice", entityId: invoice.id, description: "Denda keterlambatan dinilai otomatis.", metadata: { penaltyAmount: amount, principalOutstanding: money(principal), feeType, feeValue, gracePeriodDays: grace, dueDate: invoice.dueDate.toISOString().slice(0, 10), assessedAt: asOf.toISOString() } } });
        return true;
      }, { isolationLevel: "Serializable" });
      if (result) assessedCount++; else skippedCount++;
    } catch (error) { errors.push({ invoiceId: candidate.id, message: error instanceof Error ? error.message : "Unknown error" }); }
  }
  return { asOf: assessmentDate, assessedCount, skippedCount, failedCount: errors.length, errors };
}

export async function reverseLateFee(input: { penaltyId: string; reason: string; userId?: string | null }) {
  const reason = input.reason.trim();
  if (reason.length < 5) throw new Error("Alasan pembatalan denda minimal 5 karakter.");
  return prisma.$transaction(async (tx) => {
    const penalty = await tx.invoicePenalty.findUnique({ where: { id: input.penaltyId }, include: { invoice: { include: { rental: true } } } });
    if (!penalty) throw new Error("Catatan denda tidak ditemukan.");
    await tx.$queryRaw`SELECT "id" FROM "invoices" WHERE "id" = ${penalty.invoiceId}::uuid FOR UPDATE`;
    const current = await tx.invoicePenalty.findUnique({ where: { id: penalty.id } });
    if (!current || current.status !== "assessed") throw new Error("Denda sudah dibatalkan atau tidak aktif.");
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: penalty.invoiceId } });
    const principal = Math.max(0, cents(invoice.subtotal) - cents(invoice.discountAmount));
    if (cents(invoice.paidAmount) > principal) throw new Error("Denda tidak dapat dibatalkan karena pembayaran telah mencakup sebagian denda.");
    await tx.invoicePenalty.update({ where: { id: penalty.id }, data: { status: "reversed", reversedAt: new Date(), reversedBy: input.userId ?? null, reversalReason: reason } });
    await tx.invoice.update({ where: { id: invoice.id }, data: { penaltyAmount: { decrement: penalty.amount }, totalAmount: { decrement: penalty.amount }, status: cents(invoice.paidAmount) === 0 ? "unpaid" : "partial" } });
    await tx.activityLog.create({ data: { organizationId: penalty.invoice.rental.organizationId, userId: input.userId ?? null, action: "billing.late_fee.reversed", entityType: "InvoicePenalty", entityId: penalty.id, description: "Denda keterlambatan dibatalkan.", metadata: { invoiceId: invoice.id, amount: penalty.amount.toString(), reason } } });
    return tx.invoicePenalty.findUniqueOrThrow({ where: { id: penalty.id } });
  }, { isolationLevel: "Serializable" });
}