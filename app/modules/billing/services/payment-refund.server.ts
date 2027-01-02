import { randomUUID } from "node:crypto";
import { assertWholeRupiah, fromRefundCents, toRefundCents } from "./payment-refund-calculation";
import { prisma } from "../../../lib/db.server";
import { createMidtransRefund } from "../integrations/midtrans/midtrans.server";

type MoneyInput = string | number;

const reservingStatuses = ["pending_approval", "submitting", "pending_confirmation", "needs_review"] as const;

export async function requestPaymentRefund(input: {
  organizationId: string;
  paymentId: string;
  requestedById: string;
  amount: MoneyInput;
  reason: string;
  idempotencyKey: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const reason = input.reason.trim();
  if (reason.length < 5 || reason.length > 500) throw new Error("Alasan refund harus 5–500 karakter.");
  if (!input.idempotencyKey || input.idempotencyKey.length > 120) throw new Error("Idempotency-Key wajib diisi dan maksimal 120 karakter.");
  const amountCents = toRefundCents(input.amount);
  assertWholeRupiah(amountCents);

  const existing = await prisma.refundRequest.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) {
    if (existing.organizationId !== input.organizationId || existing.paymentId !== input.paymentId ||
        toRefundCents(existing.amount.toString()) !== amountCents || existing.reason !== reason) {
      throw new Error("Idempotency-Key sudah digunakan untuk permintaan refund yang berbeda.");
    }
    return existing;
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "payments" WHERE "id" = ${input.paymentId}::uuid FOR UPDATE`;
    const raced = await tx.refundRequest.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (raced) {
      if (raced.organizationId !== input.organizationId || raced.paymentId !== input.paymentId ||
          toRefundCents(raced.amount.toString()) !== amountCents || raced.reason !== reason) {
        throw new Error("Idempotency-Key sudah digunakan untuk permintaan refund yang berbeda.");
      }
      return raced;
    }
    const payment = await tx.payment.findFirst({
      where: { id: input.paymentId, organizationId: input.organizationId },
      include: { gatewayTransactions: { where: { provider: "midtrans" }, take: 1 } },
    });
    if (!payment) throw new Error("Pembayaran tidak ditemukan pada organisasi aktif.");
    if (payment.method !== "midtrans" || payment.status !== "success") throw new Error("Refund otomatis hanya tersedia untuk pembayaran Midtrans yang berhasil.");
    const gateway = payment.gatewayTransactions[0];
    if (!gateway?.externalTransactionId || !gateway.invoiceId || !["settlement", "partial_refund"].includes(gateway.status)) {
      throw new Error("Transaksi Midtrans belum Settlement atau tidak memiliki invoice yang dapat direfund.");
    }
    await tx.$queryRaw`SELECT "id" FROM "invoices" WHERE "id" = ${gateway.invoiceId}::uuid FOR UPDATE`;
    const allocation = await tx.paymentAllocation.aggregate({
      where: { paymentId: payment.id, invoiceId: gateway.invoiceId },
      _sum: { amount: true },
    });
    const allocatedCents = toRefundCents(allocation._sum.amount?.toString() ?? "0");
    const reserved = await tx.refundRequest.findMany({
      where: { paymentId: payment.id, status: { in: [...reservingStatuses, "succeeded"] } },
      select: { amount: true, status: true },
    });
    const alreadyReserved = reserved.reduce((sum, item) => sum + toRefundCents(item.amount.toString()), 0n);
    if (amountCents + alreadyReserved > allocatedCents) {
      throw new Error("Nominal refund melebihi saldo pembayaran yang dialokasikan dan belum direfund.");
    }
    const refund = await tx.refundRequest.create({
      data: {
        organizationId: input.organizationId,
        paymentId: payment.id,
        invoiceId: gateway.invoiceId,
        amount: fromRefundCents(amountCents),
        reason,
        idempotencyKey: input.idempotencyKey,
        refundKey: `RFD_${randomUUID().replaceAll("-", "")}`,
        requestedById: input.requestedById,
      },
    });
    await tx.activityLog.create({
      data: {
        organizationId: input.organizationId,
        userId: input.requestedById,
        action: "payment.refund.requested",
        entityType: "RefundRequest",
        entityId: refund.id,
        description: "Permintaan refund pembayaran dibuat dan menunggu persetujuan.",
        metadata: { paymentId: payment.id, invoiceId: gateway.invoiceId, amount: fromRefundCents(amountCents), reason },
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });
    return refund;
  }, { isolationLevel: "Serializable" });
}

export async function decidePaymentRefund(input: {
  refundId: string;
  organizationId: string;
  approverId: string;
  decision: "approve" | "reject";
  reason?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const decisionReason = input.reason?.trim() ?? "";
  if (input.decision === "reject" && decisionReason.length < 5) throw new Error("Alasan penolakan minimal 5 karakter.");

  if (input.decision === "reject") {
    return prisma.$transaction(async (tx) => {
      const refund = await tx.refundRequest.findFirst({ where: { id: input.refundId, organizationId: input.organizationId } });
      if (!refund) throw new Error("Permintaan refund tidak ditemukan.");
      await tx.$queryRaw`SELECT "id" FROM "payments" WHERE "id" = ${refund.paymentId}::uuid FOR UPDATE`;
      const current = await tx.refundRequest.findUniqueOrThrow({ where: { id: refund.id } });
      if (current.status !== "pending_approval") throw new Error("Permintaan refund sudah diproses.");
      if (current.requestedById === input.approverId) throw new Error("Pengaju tidak boleh menyetujui atau menolak refund sendiri.");
      const updated = await tx.refundRequest.update({
        where: { id: current.id },
        data: { status: "rejected", approvedById: input.approverId, approvedAt: new Date(), failureReason: decisionReason },
      });
      await tx.activityLog.create({
        data: {
          organizationId: input.organizationId, userId: input.approverId,
          action: "payment.refund.rejected", entityType: "RefundRequest", entityId: current.id,
          description: "Permintaan refund ditolak.", metadata: { paymentId: current.paymentId, amount: current.amount.toString(), reason: decisionReason },
          ipAddress: input.ipAddress ?? null, userAgent: input.userAgent ?? null,
        },
      });
      return updated;
    }, { isolationLevel: "Serializable" });
  }

  const claimed = await prisma.$transaction(async (tx) => {
    const refund = await tx.refundRequest.findFirst({ where: { id: input.refundId, organizationId: input.organizationId } });
    if (!refund) throw new Error("Permintaan refund tidak ditemukan.");
    await tx.$queryRaw`SELECT "id" FROM "payments" WHERE "id" = ${refund.paymentId}::uuid FOR UPDATE`;
    const current = await tx.refundRequest.findUniqueOrThrow({ where: { id: refund.id } });
    if (current.status !== "pending_approval") throw new Error("Permintaan refund sudah diproses.");
    if (current.requestedById === input.approverId) throw new Error("Pengaju tidak boleh menyetujui refund sendiri.");
    const gateway = await tx.paymentGatewayTransaction.findFirst({
      where: { paymentId: current.paymentId, provider: "midtrans" },
    });
    if (!gateway?.externalTransactionId) throw new Error("Referensi transaksi Midtrans tidak tersedia.");
    const updated = await tx.refundRequest.update({
      where: { id: current.id },
      data: { status: "submitting", approvedById: input.approverId, approvedAt: new Date() },
    });
    await tx.activityLog.create({
      data: {
        organizationId: input.organizationId, userId: input.approverId,
        action: "payment.refund.approved", entityType: "RefundRequest", entityId: current.id,
        description: "Permintaan refund disetujui dan dikirim ke Midtrans.",
        metadata: { paymentId: current.paymentId, amount: current.amount.toString(), refundKey: current.refundKey },
        ipAddress: input.ipAddress ?? null, userAgent: input.userAgent ?? null,
      },
    });
    return { refund: updated, orderId: gateway.externalTransactionId };
  }, { isolationLevel: "Serializable" });

  try {
    const response = await createMidtransRefund({
      orderId: claimed.orderId,
      refundKey: claimed.refund.refundKey,
      amount: claimed.refund.amount.toString(),
      reason: claimed.refund.reason,
    });
    if (response.status_code !== "200") {
      await prisma.refundRequest.updateMany({
        where: { id: claimed.refund.id, status: "submitting" },
        data: { status: "failed", providerStatus: response.status_code ?? "unknown", providerResponse: response as object, failureReason: response.status_message ?? "Midtrans tidak mengonfirmasi penerimaan refund." },
      });
      return prisma.refundRequest.findUniqueOrThrow({ where: { id: claimed.refund.id } });
    }
    await prisma.refundRequest.updateMany({
      where: { id: claimed.refund.id, status: "submitting" },
      data: {
        status: "pending_confirmation",
        providerStatus: response.transaction_status ?? "refund_requested",
        providerRefundId: response.refund_chargeback_id == null ? null : String(response.refund_chargeback_id),
        providerResponse: response as object,
      },
    });
    return prisma.refundRequest.findUniqueOrThrow({ where: { id: claimed.refund.id } });
  } catch (error) {
    const statusCode = (error as { statusCode?: number })?.statusCode;
    await prisma.refundRequest.updateMany({
      where: { id: claimed.refund.id, status: "submitting" },
      data: {
        status: statusCode && statusCode >= 400 && statusCode < 500 ? "failed" : "needs_review",
        failureReason: error instanceof Error ? error.message.slice(0, 500) : "Hasil pengiriman refund tidak diketahui.",
      },
    }).catch(() => undefined);
    throw error;
  }
}
