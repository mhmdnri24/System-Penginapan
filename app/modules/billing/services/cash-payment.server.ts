import { randomUUID } from "node:crypto";
import { prisma } from "../../../lib/db.server";

export async function recordCashPayment(input: {
  invoiceId: string;
  organizationId: string;
  userId: string;
  idempotencyKey: string;
  amount: number;
  notes?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  if (!input.idempotencyKey || input.idempotencyKey.length > 120) {
    throw new Error("Kunci transaksi tidak valid. Muat ulang halaman lalu coba kembali.");
  }
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
    throw new Error("Nominal cash harus berupa rupiah bulat lebih dari nol.");
  }

  const existing = await prisma.payment.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: { allocations: { select: { invoiceId: true } } },
  });
  if (existing) {
    if (existing.organizationId !== input.organizationId || existing.method !== "cash" ||
        !existing.allocations.some((allocation) => allocation.invoiceId === input.invoiceId)) {
      throw new Error("Kunci transaksi sudah digunakan untuk pembayaran lain.");
    }
    return { paymentId: existing.id, paymentNumber: existing.paymentNumber, reused: true };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${input.invoiceId}::uuid FOR UPDATE`;
      const invoice = await tx.invoice.findFirst({
        where: { id: input.invoiceId, rental: { organizationId: input.organizationId } },
        include: {
          rental: {
            include: {
              residents: {
                where: { isPrimary: true, status: "active" },
                include: { resident: { select: { id: true, status: true } } },
              },
            },
          },
        },
      });
      if (!invoice) throw new Error("Invoice tidak ditemukan pada organisasi aktif.");
      if (invoice.status === "draft" || invoice.status === "cancelled") {
        throw new Error("Invoice belum dapat menerima pembayaran.");
      }
      const resident = invoice.rental.residents[0]?.resident;
      if (!resident || resident.status !== "active") {
        throw new Error("Penghuni utama aktif belum terhubung ke invoice.");
      }

      const activeGateway = await tx.paymentGatewayTransaction.findFirst({
        where: { invoiceId: invoice.id, provider: "midtrans", status: { in: ["creating", "pending", "unknown"] } },
        select: { id: true },
      });
      if (activeGateway) {
        throw new Error("Masih ada transaksi online aktif untuk invoice ini. Selesaikan atau tunggu statusnya terkonfirmasi sebelum menerima pembayaran cash.");
      }

      const aggregate = await tx.paymentAllocation.aggregate({
        where: { invoiceId: invoice.id },
        _sum: { amount: true, refundedAmount: true },
      });
      const allocated = Number(aggregate._sum.amount?.toString() ?? "0") -
        Number(aggregate._sum.refundedAmount?.toString() ?? "0");
      const outstanding = Math.max(0, Number(invoice.totalAmount.toString()) - allocated);
      if (input.amount > outstanding) {
        throw new Error("Nominal pembayaran melebihi sisa tagihan terbaru.");
      }

      const paymentNumber = `CASH-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`;
      const payment = await tx.payment.create({
        data: {
          organizationId: input.organizationId,
          residentId: resident.id,
          paymentNumber,
          idempotencyKey: input.idempotencyKey,
          amount: input.amount,
          unallocatedAmount: 0,
          method: "cash",
          paidAt: new Date(),
          status: "success",
          notes: input.notes?.trim().slice(0, 500) || `Pembayaran cash invoice ${invoice.invoiceNumber}`,
        },
      });
      await tx.paymentAllocation.create({
        data: { paymentId: payment.id, invoiceId: invoice.id, amount: input.amount },
      });

      const paidAmount = allocated + input.amount;
      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount,
          status: paidAmount >= Number(invoice.totalAmount.toString()) ? "paid" : "partial",
        },
      });
      await tx.activityLog.create({
        data: {
          organizationId: input.organizationId,
          userId: input.userId,
          action: "payment.cash_received",
          entityType: "Payment",
          entityId: payment.id,
          description: `Menerima pembayaran cash ${input.amount} untuk invoice ${invoice.invoiceNumber}.`,
          metadata: { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, amount: input.amount },
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
        },
      });
      return { paymentId: payment.id, paymentNumber: payment.paymentNumber, reused: false };
    });
  } catch (error) {
    if ((error as { code?: string })?.code === "P2002") {
      const raced = await prisma.payment.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { allocations: { select: { invoiceId: true } } },
      });
      if (raced && raced.organizationId === input.organizationId && raced.method === "cash" &&
          raced.allocations.some((allocation) => allocation.invoiceId === input.invoiceId)) {
        return { paymentId: raced.id, paymentNumber: raced.paymentNumber, reused: true };
      }
    }
    throw error;
  }
}
