import { fromRefundCents, toRefundCents } from "./payment-refund-calculation";
import type { Prisma } from "../../../generated/prisma/client.js";
export async function applyMidtransRefundNotification(tx: Prisma.TransactionClient, input: {
  paymentId: string;
  refundKey: string;
  refundAmount?: string;
  bankConfirmedAt?: string;
  providerRefundId?: string;
  payload: object;
}) {
  const refund = await tx.refundRequest.findUnique({ where: { refundKey: input.refundKey } });
  if (!refund || refund.paymentId !== input.paymentId) return { matched: false, confirmed: false };
  if (input.refundAmount && toRefundCents(input.refundAmount) !== toRefundCents(refund.amount.toString())) {
    throw new Error("Nominal notifikasi refund tidak sesuai dengan permintaan.");
  }
  if (!input.bankConfirmedAt) {
    if (refund.status === "submitting") {
      await tx.refundRequest.update({
        where: { id: refund.id },
        data: { status: "pending_confirmation", providerResponse: input.payload, providerRefundId: input.providerRefundId },
      });
    }
    return { matched: true, confirmed: false };
  }
  if (refund.status === "succeeded") return { matched: true, confirmed: true };
  if (!["submitting", "pending_confirmation", "needs_review"].includes(refund.status)) {
    return { matched: true, confirmed: false };
  }
  const confirmedAt = new Date(input.bankConfirmedAt);
  if (Number.isNaN(confirmedAt.getTime())) throw new Error("Tanggal konfirmasi bank tidak valid.");
  await tx.refundRequest.update({
    where: { id: refund.id },
    data: {
      status: "succeeded",
      bankConfirmedAt: confirmedAt,
      providerRefundId: input.providerRefundId,
      providerResponse: input.payload,
      failureReason: null,
    },
  });
  if (refund.invoiceId) {
    await tx.$queryRaw`SELECT "id" FROM "invoices" WHERE "id" = ${refund.invoiceId}::uuid FOR UPDATE`;
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: refund.invoiceId } });
    const allocation = await tx.paymentAllocation.findUnique({
      where: { paymentId_invoiceId: { paymentId: refund.paymentId, invoiceId: refund.invoiceId } },
    });
    if (!allocation) throw new Error("Alokasi pembayaran untuk refund tidak ditemukan.");
    const refundedBefore = toRefundCents(allocation.refundedAmount.toString());
    const refundCents = toRefundCents(refund.amount.toString());
    if (refundedBefore + refundCents > toRefundCents(allocation.amount.toString())) {
      throw new Error("Refund terkonfirmasi melebihi alokasi pembayaran.");
    }
    await tx.paymentAllocation.update({
      where: { id: allocation.id },
      data: { refundedAmount: { increment: fromRefundCents(refundCents) } },
    });
    const allocations = await tx.paymentAllocation.aggregate({
      where: { invoiceId: invoice.id },
      _sum: { amount: true, refundedAmount: true },
    });
    const paidCents = toRefundCents(allocations._sum.amount?.toString() ?? "0") -
      toRefundCents(allocations._sum.refundedAmount?.toString() ?? "0");
    const totalCents = toRefundCents(invoice.totalAmount.toString());
    const nextStatus = paidCents >= totalCents ? "paid" :
      paidCents > 0n ? (invoice.dueDate < new Date() ? "overdue" : "partial") :
      (invoice.dueDate < new Date() ? "overdue" : "unpaid");
    await tx.invoice.update({
      where: { id: invoice.id },
      data: { paidAmount: fromRefundCents(paidCents), status: nextStatus },
    });
  }
  await tx.activityLog.create({
    data: {
      organizationId: refund.organizationId,
      action: "payment.refund.confirmed",
      entityType: "RefundRequest",
      entityId: refund.id,
      description: "Refund telah dikonfirmasi oleh bank/payment provider.",
      metadata: { paymentId: refund.paymentId, invoiceId: refund.invoiceId, amount: refund.amount.toString(), refundKey: refund.refundKey, bankConfirmedAt: confirmedAt.toISOString() },
    },
  });
  const confirmed = await tx.refundRequest.aggregate({
    where: { paymentId: refund.paymentId, status: "succeeded" },
    _sum: { amount: true },
  });
  const payment = await tx.payment.findUniqueOrThrow({ where: { id: refund.paymentId } });
  if (toRefundCents(confirmed._sum.amount?.toString() ?? "0") >= toRefundCents(payment.amount.toString())) {
    await tx.payment.update({ where: { id: payment.id }, data: { status: "refunded" } });
  }
  return { matched: true, confirmed: true };
}
