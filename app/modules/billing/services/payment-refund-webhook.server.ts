import type { Prisma } from "../../../generated/prisma/client.js";
function cents(value: string | number): bigint {
  const text = String(value).trim();
  if (!/^\\d+(\\.\\d{1,2})?$/.test(text)) throw new Error("Nominal refund tidak valid.");
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
}
const money = (value: bigint) => `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;

export async function applyMidtransRefundNotification(tx: Prisma.TransactionClient, input: {
  paymentId: string;
  refundKey: string;
  refundAmount?: string;
  bankConfirmedAt?: string;
  payload: object;
}) {
  const refund = await tx.refundRequest.findUnique({ where: { refundKey: input.refundKey } });
  if (!refund || refund.paymentId !== input.paymentId) return { matched: false, confirmed: false };
  if (input.refundAmount && cents(input.refundAmount) !== cents(refund.amount.toString())) {
    throw new Error("Nominal notifikasi refund tidak sesuai dengan permintaan.");
  }
  if (!input.bankConfirmedAt) {
    if (refund.status === "submitting") {
      await tx.refundRequest.update({
        where: { id: refund.id },
        data: { status: "pending_confirmation", providerResponse: input.payload },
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
      providerResponse: input.payload,
      failureReason: null,
    },
  });
  if (refund.invoiceId) {
    await tx.$queryRaw`SELECT "id" FROM "invoices" WHERE "id" = ${refund.invoiceId}::uuid FOR UPDATE`;
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: refund.invoiceId } });
    const paidCents = cents(invoice.paidAmount.toString());
    const refundCents = cents(refund.amount.toString());
    if (refundCents > paidCents) throw new Error("Refund terkonfirmasi melebihi nilai pembayaran invoice.");
    const newPaid = paidCents - refundCents;
    await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        paidAmount: money(newPaid),
        status: newPaid >= cents(invoice.totalAmount.toString()) ? "paid" : newPaid > 0n ? "partial" : "unpaid",
      },
    });
  }
  const confirmed = await tx.refundRequest.aggregate({
    where: { paymentId: refund.paymentId, status: "succeeded" },
    _sum: { amount: true },
  });
  const payment = await tx.payment.findUniqueOrThrow({ where: { id: refund.paymentId } });
  if (cents(confirmed._sum.amount?.toString() ?? "0") >= cents(payment.amount.toString())) {
    await tx.payment.update({ where: { id: payment.id }, data: { status: "refunded" } });
  }
  return { matched: true, confirmed: true };
}
