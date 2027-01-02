import { randomUUID } from "node:crypto";
import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../../lib/db.server";
import { calculateDepositSettlement, fromDepositCents, toDepositCents } from "./rental-deposit-settlement-calculation";

const METHODS = ["cash", "bank_transfer", "virtual_account", "ewallet", "qris", "other"] as const;
type DepositMethod = typeof METHODS[number];

function assertMethod(value: string): DepositMethod {
  if (!METHODS.includes(value as DepositMethod)) throw new Error("Metode penerimaan/pengembalian deposit tidak valid.");
  return value as DepositMethod;
}

function amountCents(value: { toString(): string }) {
  return toDepositCents(value.toString());
}

async function logDeposit(tx: Prisma.TransactionClient, input: {
  organizationId: string; userId: string; action: string; entityType: string; entityId: string;
  description: string; metadata?: Prisma.InputJsonValue; ipAddress?: string | null; userAgent?: string | null;
}) {
  await tx.activityLog.create({ data: {
    organizationId: input.organizationId, userId: input.userId, action: input.action,
    entityType: input.entityType, entityId: input.entityId, description: input.description,
    metadata: input.metadata, ipAddress: input.ipAddress ?? null, userAgent: input.userAgent ?? null,
  } });
}

export async function listRentalDepositSettlements(organizationId: string) {
  const rentals = await prisma.rental.findMany({
    where: { organizationId, depositAmount: { gt: 0 }, status: { in: ["active", "expired", "terminated"] } },
    include: {
      property: { select: { name: true } },
      room: { select: { code: true, name: true } },
      residents: { where: { isPrimary: true }, include: { resident: { select: { fullName: true } } } },
      depositReceipts: { orderBy: { receivedAt: "desc" }, include: { recordedBy: { select: { name: true } }, voidedBy: { select: { name: true } } } },
      depositSettlement: {
        include: {
          deductions: { orderBy: { createdAt: "asc" } },
          requestedBy: { select: { name: true } },
          approvedBy: { select: { name: true } },
          paidBy: { select: { name: true } },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  const settlementIds = rentals.flatMap((rental) => rental.depositSettlement ? [rental.depositSettlement.id] : []);
  const history = settlementIds.length ? await prisma.activityLog.findMany({
    where: { organizationId, entityType: "RentalDepositSettlement", entityId: { in: settlementIds } },
    include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 300,
  }) : [];
  const historyBySettlement = new Map<string, typeof history>();
  for (const event of history) {
    if (!event.entityId) continue;
    historyBySettlement.set(event.entityId, [...(historyBySettlement.get(event.entityId) ?? []), event]);
  }
  return rentals.map((rental) => ({
    id: rental.id, idempotencyKey: randomUUID(), code: rental.rentalCode, status: rental.status,
    property: rental.property.name, room: rental.room.name ?? rental.room.code,
    resident: rental.residents[0]?.resident.fullName ?? "Penghuni tidak ditemukan",
    contractedDeposit: rental.depositAmount.toString(),
    receipts: rental.depositReceipts.map((receipt) => ({
      id: receipt.id, number: receipt.receiptNumber, amount: receipt.amount.toString(),
      method: receipt.method, reference: receipt.referenceNumber, notes: receipt.notes,
      receivedAt: receipt.receivedAt.toISOString(), recordedBy: receipt.recordedBy.name,
      voidedAt: receipt.voidedAt?.toISOString() ?? null, voidReason: receipt.voidReason, voidedBy: receipt.voidedBy?.name ?? null,
    })),
    receivedAmount: fromDepositCents(rental.depositReceipts.filter((receipt) => !receipt.voidedAt).reduce((sum, receipt) => sum + amountCents(receipt.amount), 0n)),
    settlement: rental.depositSettlement ? {
      id: rental.depositSettlement.id, number: rental.depositSettlement.settlementNumber,
      status: rental.depositSettlement.status, requestedById: rental.depositSettlement.requestedById, receivedAmount: rental.depositSettlement.receivedAmount.toString(),
      deductionTotal: rental.depositSettlement.deductionTotal.toString(),
      refundAmount: rental.depositSettlement.refundAmount.toString(), notes: rental.depositSettlement.notes,
      rejectionReason: rental.depositSettlement.rejectionReason,
      requestedBy: rental.depositSettlement.requestedBy.name,
      approvedBy: rental.depositSettlement.approvedBy?.name ?? null,
      paidBy: rental.depositSettlement.paidBy?.name ?? null,
      approvedAt: rental.depositSettlement.approvedAt?.toISOString() ?? null,
      paidAt: rental.depositSettlement.paidAt?.toISOString() ?? null,
      payoutMethod: rental.depositSettlement.payoutMethod,
      payoutReference: rental.depositSettlement.payoutReference,
      deductions: rental.depositSettlement.deductions.map((d) => ({ category: d.category, description: d.description, amount: d.amount.toString() })),
      history: (historyBySettlement.get(rental.depositSettlement.id) ?? []).map((event) => ({ action: event.action, description: event.description, user: event.user?.name ?? "Sistem", createdAt: event.createdAt.toISOString() })),
    } : null,
  }));
}

export async function recordRentalDepositReceipt(input: {
  organizationId: string; rentalId: string; recordedById: string; amount: string;
  method: string; referenceNumber?: string; receivedAt: string; notes?: string;
  idempotencyKey: string; ipAddress?: string | null; userAgent?: string | null;
}) {
  const cents = toDepositCents(input.amount);
  if (cents <= 0n) throw new Error("Nominal deposit harus lebih besar dari nol.");
  const method = input.method;
  assertMethod(method);
  if (!input.idempotencyKey || input.idempotencyKey.length > 120) throw new Error("Kunci idempotensi tidak valid.");
  if (input.referenceNumber && input.referenceNumber.length > 120) throw new Error("Nomor referensi maksimal 120 karakter.");
  if (method !== "cash" && method !== "other" && !input.referenceNumber?.trim()) {
    throw new Error("Nomor referensi transaksi wajib diisi untuk metode non-tunai.");
  }
  if (input.notes && input.notes.length > 500) throw new Error("Catatan maksimal 500 karakter.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.receivedAt)) throw new Error("Tanggal penerimaan deposit tidak valid.");
  const receivedAt = new Date(input.receivedAt + "T00:00:00.000Z");
  if (Number.isNaN(receivedAt.getTime()) || receivedAt.toISOString().slice(0, 10) !== input.receivedAt) {
    throw new Error("Tanggal penerimaan deposit tidak valid.");
  }

  const existing = await prisma.rentalDepositReceipt.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  const assertSameReceipt = (receipt: { organizationId: string; rentalId: string; amount: { toString(): string }; method: string; referenceNumber: string | null }) => {
    if (receipt.organizationId !== input.organizationId || receipt.rentalId !== input.rentalId ||
      amountCents(receipt.amount) !== cents || receipt.method !== method ||
      receipt.referenceNumber !== (input.referenceNumber?.trim() || null)) {
      throw new Error("Kunci idempotensi sudah digunakan untuk penerimaan deposit yang berbeda.");
    }
  };
  if (existing) {
    assertSameReceipt(existing);
    return existing;
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "rentals" WHERE "id" = ${input.rentalId}::uuid FOR UPDATE`;
    const rental = await tx.rental.findFirst({ where: { id: input.rentalId, organizationId: input.organizationId } });
    if (!rental || !["active", "expired", "terminated"].includes(rental.status)) throw new Error("Kontrak tidak ditemukan atau belum aktif.");
    const settlement = await tx.rentalDepositSettlement.findUnique({ where: { rentalId: rental.id } });
    if (settlement && settlement.status !== "rejected") throw new Error("Penerimaan deposit dikunci setelah settlement diajukan. Tolak settlement terlebih dahulu jika perlu koreksi.");
    const raced = await tx.rentalDepositReceipt.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (raced) {
      assertSameReceipt(raced);
      return raced;
    }
    if (input.referenceNumber?.trim()) {
      const duplicateReference = await tx.rentalDepositReceipt.findFirst({
        where: { organizationId: input.organizationId, method, referenceNumber: input.referenceNumber.trim() },
      });
      if (duplicateReference) throw new Error("Nomor referensi transaksi sudah pernah dicatat sebagai penerimaan deposit.");
    }
    const receipts = await tx.rentalDepositReceipt.findMany({ where: { rentalId: rental.id, voidedAt: null }, select: { amount: true } });
    const receivedBefore = receipts.reduce((sum, receipt) => sum + amountCents(receipt.amount), 0n);
    if (receivedBefore + cents > amountCents(rental.depositAmount)) throw new Error("Total penerimaan akan melebihi nilai deposit pada kontrak.");
    const receipt = await tx.rentalDepositReceipt.create({ data: {
      organizationId: input.organizationId, rentalId: rental.id,
      receiptNumber: `DPR-${new Date().toISOString().slice(0,10).replaceAll("-", "")}-${randomUUID().slice(0,8).toUpperCase()}`,
      idempotencyKey: input.idempotencyKey, amount: fromDepositCents(cents),
      method, referenceNumber: input.referenceNumber?.trim() || null,
      receivedAt, notes: input.notes?.trim() || null, recordedById: input.recordedById,
    } });
    await logDeposit(tx, { organizationId: input.organizationId, userId: input.recordedById,
      action: "rental.deposit.received", entityType: "RentalDepositReceipt", entityId: receipt.id,
      description: `Mencatat penerimaan deposit untuk kontrak ${rental.rentalCode}.`,
      metadata: { rentalId: rental.id, receiptNumber: receipt.receiptNumber, amount: fromDepositCents(cents), method, referenceNumber: input.referenceNumber ?? null },
      ipAddress: input.ipAddress, userAgent: input.userAgent });
    return receipt;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function submitRentalDepositSettlement(input: {
  organizationId: string; rentalId: string; requestedById: string;
  deductions: Array<{ category: string; description: string; amount: string }>;
  notes?: string; ipAddress?: string | null; userAgent?: string | null;
}) {
  if (input.deductions.length > 20) throw new Error("Maksimal 20 baris potongan.");
  if (input.notes && input.notes.length > 500) throw new Error("Catatan maksimal 500 karakter.");
  const normalized = input.deductions.map((d) => {
    const category = d.category.trim(), description = d.description.trim();
    if (!category || category.length > 60 || !description || description.length > 500) throw new Error("Kategori dan uraian setiap potongan wajib diisi.");
    const cents = toDepositCents(d.amount);
    if (cents <= 0n) throw new Error("Nominal potongan harus lebih besar dari nol.");
    return { category, description, amount: fromDepositCents(cents) };
  });

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "rentals" WHERE "id" = ${input.rentalId}::uuid FOR UPDATE`;
    const rental = await tx.rental.findFirst({ where: { id: input.rentalId, organizationId: input.organizationId } });
    if (!rental || !["terminated", "expired"].includes(rental.status)) throw new Error("Settlement hanya dapat diajukan setelah kontrak berakhir atau dihentikan.");
    const receipts = await tx.rentalDepositReceipt.findMany({ where: { rentalId: rental.id, voidedAt: null }, select: { amount: true } });
    const received = receipts.reduce((sum, receipt) => sum + amountCents(receipt.amount), 0n);
    const calculation = calculateDepositSettlement(fromDepositCents(received), normalized.map((d) => d.amount));
    const existing = await tx.rentalDepositSettlement.findUnique({ where: { rentalId: rental.id } });
    if (existing && !["rejected"].includes(existing.status)) throw new Error("Settlement untuk kontrak ini sudah diajukan atau diselesaikan.");
    let settlement;
    if (existing) {
      await tx.rentalDepositDeduction.deleteMany({ where: { settlementId: existing.id } });
      settlement = await tx.rentalDepositSettlement.update({ where: { id: existing.id }, data: {
        status: "pending_approval", receivedAmount: calculation.receivedAmount,
        deductionTotal: calculation.deductionTotal, refundAmount: calculation.refundAmount,
        notes: input.notes?.trim() || null, requestedById: input.requestedById,
        approvedById: null, approvedAt: null, paidById: null, paidAt: null,
        payoutMethod: null, payoutReference: null, rejectionReason: null,
        deductions: { create: normalized },
      } });
    } else {
      settlement = await tx.rentalDepositSettlement.create({ data: {
        organizationId: input.organizationId, rentalId: rental.id,
        settlementNumber: `DST-${new Date().toISOString().slice(0,10).replaceAll("-", "")}-${randomUUID().slice(0,8).toUpperCase()}`,
        status: "pending_approval", receivedAmount: calculation.receivedAmount,
        deductionTotal: calculation.deductionTotal, refundAmount: calculation.refundAmount,
        notes: input.notes?.trim() || null, requestedById: input.requestedById,
        deductions: { create: normalized },
      } });
    }
    await logDeposit(tx, { organizationId: input.organizationId, userId: input.requestedById,
      action: "rental.deposit.settlement.requested", entityType: "RentalDepositSettlement", entityId: settlement.id,
      description: `Mengajukan settlement deposit kontrak ${rental.rentalCode}.`,
      metadata: { settlementNumber: settlement.settlementNumber, ...calculation, deductions: normalized },
      ipAddress: input.ipAddress, userAgent: input.userAgent });
    return settlement;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function decideRentalDepositSettlement(input: {
  organizationId: string; settlementId: string; approverId: string;
  decision: "approve" | "reject"; reason?: string; ipAddress?: string | null; userAgent?: string | null;
}) {
  const reason = input.reason?.trim() ?? "";
  if (input.decision === "reject" && reason.length < 5) throw new Error("Alasan penolakan minimal 5 karakter.");
  return prisma.$transaction(async (tx) => {
    const found = await tx.rentalDepositSettlement.findFirst({ where: { id: input.settlementId, organizationId: input.organizationId }, select: { rentalId: true } });
    if (!found) throw new Error("Settlement deposit tidak ditemukan.");
    await tx.$queryRaw`SELECT "id" FROM "rentals" WHERE "id" = ${found.rentalId}::uuid FOR UPDATE`;
    const current = await tx.rentalDepositSettlement.findUniqueOrThrow({ where: { id: input.settlementId } });
    if (current.status !== "pending_approval") throw new Error("Settlement sudah diproses.");
    if (current.requestedById === input.approverId) throw new Error("Pengaju tidak boleh menyetujui atau menolak settlement sendiri.");
    const updated = await tx.rentalDepositSettlement.update({ where: { id: current.id }, data: input.decision === "approve"
      ? { status: "approved", approvedById: input.approverId, approvedAt: new Date() }
      : { status: "rejected", approvedById: input.approverId, approvedAt: new Date(), rejectionReason: reason } });
    await logDeposit(tx, { organizationId: input.organizationId, userId: input.approverId,
      action: input.decision === "approve" ? "rental.deposit.settlement.approved" : "rental.deposit.settlement.rejected",
      entityType: "RentalDepositSettlement", entityId: current.id,
      description: input.decision === "approve" ? "Settlement deposit disetujui." : "Settlement deposit ditolak.",
      metadata: { settlementNumber: current.settlementNumber, reason: reason || null, refundAmount: current.refundAmount.toString() },
      ipAddress: input.ipAddress, userAgent: input.userAgent });
    return updated;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function completeRentalDepositSettlement(input: {
  organizationId: string; settlementId: string; paidById: string;
  method?: string; reference?: string; ipAddress?: string | null; userAgent?: string | null;
}) {
  const method = input.method;
  if (method) assertMethod(method);
  const payoutMethod: DepositMethod | null = method ? assertMethod(method) : null;
  if (input.reference && input.reference.length > 120) throw new Error("Referensi pembayaran maksimal 120 karakter.");
  return prisma.$transaction(async (tx) => {
    const found = await tx.rentalDepositSettlement.findFirst({ where: { id: input.settlementId, organizationId: input.organizationId }, select: { rentalId: true } });
    if (!found) throw new Error("Settlement deposit tidak ditemukan.");
    await tx.$queryRaw`SELECT "id" FROM "rentals" WHERE "id" = ${found.rentalId}::uuid FOR UPDATE`;
    const current = await tx.rentalDepositSettlement.findUniqueOrThrow({ where: { id: input.settlementId } });
    if (current.status !== "approved") throw new Error("Hanya settlement yang disetujui yang dapat diselesaikan.");
    if (amountCents(current.refundAmount) > 0n && (!method || !input.reference?.trim())) {
      throw new Error("Metode dan nomor referensi pengembalian wajib diisi.");
    }
    const updated = await tx.rentalDepositSettlement.update({ where: { id: current.id }, data: {
      status: "paid", paidById: input.paidById, paidAt: new Date(),
      payoutMethod, payoutReference: input.reference?.trim() || null,
    } });
    await logDeposit(tx, { organizationId: input.organizationId, userId: input.paidById,
      action: "rental.deposit.settlement.paid", entityType: "RentalDepositSettlement", entityId: current.id,
      description: "Settlement deposit telah diselesaikan.",
      metadata: { settlementNumber: current.settlementNumber, refundAmount: current.refundAmount.toString(), payoutMethod: method ?? null, payoutReference: input.reference ?? null },
      ipAddress: input.ipAddress, userAgent: input.userAgent });
    return updated;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}


export async function voidRentalDepositReceipt(input: {
  organizationId: string; rentalId: string; receiptId: string; voidedById: string;
  reason: string; ipAddress?: string | null; userAgent?: string | null;
}) {
  const reason = input.reason.trim();
  if (reason.length < 5 || reason.length > 500) throw new Error("Alasan pembatalan kuitansi harus 5–500 karakter.");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "rentals" WHERE "id" = ${input.rentalId}::uuid FOR UPDATE`;
    const rental = await tx.rental.findFirst({ where: { id: input.rentalId, organizationId: input.organizationId } });
    if (!rental) throw new Error("Kontrak tidak ditemukan.");
    const settlement = await tx.rentalDepositSettlement.findUnique({ where: { rentalId: rental.id } });
    if (settlement && settlement.status !== "rejected") throw new Error("Kuitansi tidak dapat dibatalkan setelah settlement diajukan.");
    const receipt = await tx.rentalDepositReceipt.findFirst({ where: { id: input.receiptId, rentalId: rental.id, organizationId: input.organizationId } });
    if (!receipt) throw new Error("Kuitansi deposit tidak ditemukan.");
    if (receipt.voidedAt) throw new Error("Kuitansi deposit sudah dibatalkan.");
    const updated = await tx.rentalDepositReceipt.update({ where: { id: receipt.id }, data: {
      voidedAt: new Date(), voidedById: input.voidedById, voidReason: reason,
    } });
    await logDeposit(tx, { organizationId: input.organizationId, userId: input.voidedById,
      action: "rental.deposit.receipt.voided", entityType: "RentalDepositReceipt", entityId: receipt.id,
      description: "Membatalkan kuitansi deposit " + receipt.receiptNumber + ".",
      metadata: { rentalId: rental.id, receiptNumber: receipt.receiptNumber, amount: receipt.amount.toString(), reason },
      ipAddress: input.ipAddress, userAgent: input.userAgent });
    return updated;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
