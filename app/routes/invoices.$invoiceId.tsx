import { data, Form, Link, useActionData, useNavigation } from "react-router";
import type { Route } from "./+types/invoices.$invoiceId";
import { PageHeader } from "../components/page-header";
import { Alert, Badge, Button, Card, Field, Input } from "../components/ui";
import { requirePermission } from "../lib/auth.server";
import { prisma } from "../lib/db.server";
import { reverseLateFee } from "../modules/billing/services/late-fee.server";

function money(value: string | number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value));
}
function dateTime(value: Date | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(value);
}
function dateOnly(value: Date | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "UTC" }).format(value);
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const auth = await requirePermission(request, "invoices.view");
  const invoice = await prisma.invoice.findFirst({
    where: { id: params.invoiceId, rental: { organizationId: auth.organization.id } },
    include: {
      items: { orderBy: { createdAt: "asc" } },
      penalties: { orderBy: { assessedAt: "desc" } },
      allocations: { orderBy: { createdAt: "desc" }, include: { payment: { include: { refunds: { where: { invoiceId: params.invoiceId }, orderBy: { createdAt: "desc" } }, gatewayTransactions: { where: { provider: "midtrans" }, orderBy: { createdAt: "desc" }, take: 1 } } } } },
      rental: {
        include: {
          property: { select: { name: true } },
          room: { select: { code: true, name: true } },
          residents: { where: { isPrimary: true, status: "active" }, include: { resident: { select: { fullName: true } } } },
        },
      },
    },
  });
  if (!invoice) throw new Response("Invoice tidak ditemukan.", { status: 404 });
  return {
    invoice: {
      id: invoice.id, number: invoice.invoiceNumber, status: invoice.status, type: invoice.invoiceType,
      issueDate: dateOnly(invoice.issueDate), dueDate: dateOnly(invoice.dueDate),
      subtotal: money(invoice.subtotal.toString()), discount: money(invoice.discountAmount.toString()),
      penaltyAmount: money(invoice.penaltyAmount.toString()), total: money(invoice.totalAmount.toString()),
      paid: money(invoice.paidAmount.toString()),
      balance: money(Math.max(0, Number(invoice.totalAmount.toString()) - Number(invoice.paidAmount.toString()))),
      tenant: invoice.rental.residents[0]?.resident.fullName ?? "Penghuni belum ditentukan",
      property: invoice.rental.property.name, room: invoice.rental.room.name ?? invoice.rental.room.code,
      items: invoice.items.map((item) => ({ id: item.id, description: item.description, quantity: item.quantity.toString(), total: money(item.totalPrice.toString()) })),
      payments: invoice.allocations.map((allocation) => ({ id: allocation.id, number: allocation.payment.paymentNumber, method: allocation.payment.method, status: allocation.payment.status, paidAt: dateTime(allocation.payment.paidAt), amount: money(allocation.amount.toString()), refunded: money(allocation.refundedAmount.toString()), refunds: allocation.payment.refunds.map((refund) => ({ id: refund.id, amount: money(refund.amount.toString()), status: refund.status, reason: refund.reason, createdAt: dateTime(refund.createdAt), bankConfirmedAt: dateTime(refund.bankConfirmedAt), failureReason: refund.failureReason })), gatewayStatus: allocation.payment.gatewayTransactions[0]?.status ?? null })),
      penalties: invoice.penalties.map((penalty) => ({
        id: penalty.id, amount: money(penalty.amount.toString()), principal: money(penalty.principalOutstanding.toString()),
        feeType: penalty.feeType, feeValue: money(penalty.feeValue.toString()), graceDays: penalty.gracePeriodDays,
        dueDate: dateOnly(penalty.dueDate), assessedAt: dateTime(penalty.assessedAt), status: penalty.status,
        reversedAt: dateTime(penalty.reversedAt), reason: penalty.reversalReason,
      })),
    },
    canReverse: auth.permissions.includes("invoices.late_fee.reverse"),
    canReceiveCash: auth.permissions.includes("payments.create"),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const auth = await requirePermission(request, "invoices.late_fee.reverse");
  const form = await request.formData();
  const penaltyId = String(form.get("penaltyId") ?? "");
  const reason = String(form.get("reason") ?? "");
  if (!penaltyId) return data({ ok: false, message: "Catatan denda tidak valid." }, { status: 400 });
  const ownedPenalty = await prisma.invoicePenalty.findFirst({
    where: { id: penaltyId, invoiceId: params.invoiceId, invoice: { rental: { organizationId: auth.organization.id } } },
    select: { id: true },
  });
  if (!ownedPenalty) return data({ ok: false, message: "Catatan denda tidak ditemukan pada organisasi ini." }, { status: 404 });
  try {
    await reverseLateFee({
      penaltyId, reason, userId: auth.user.id,
      ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
      userAgent: request.headers.get("user-agent"),
    });
    return data({ ok: true, message: "Denda berhasil dibatalkan. Perubahan tercatat pada riwayat aktivitas." });
  } catch (error) {
    return data({ ok: false, message: error instanceof Error ? error.message : "Denda gagal dibatalkan." }, { status: 400 });
  }
}

export default function InvoiceDetailPage({ loaderData }: Route.ComponentProps) {
  const { invoice, canReverse, canReceiveCash } = loaderData;
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  return (
    <div className="space-y-5">
      <PageHeader title={invoice.number} description={`Invoice ${invoice.type} · ${invoice.tenant} · ${invoice.property} / ${invoice.room}`} actions={<div className="flex flex-wrap gap-2">{canReceiveCash && invoice.status !== "paid" && !["draft", "cancelled"].includes(invoice.status) && <Link to={`/tagihan/${invoice.id}/pembayaran-cash`} className="btn-primary inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold">Terima Cash</Link>}<Link to="/tagihan" className="soft rounded-full px-4 py-2 text-sm font-semibold">Kembali ke Tagihan</Link></div>} />
      {result?.message && <Alert tone={result.ok ? "success" : "danger"} title={result.message} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><p className="text-xs text-stone-500">Total Invoice</p><p className="mt-1 text-xl font-bold">{invoice.total}</p></Card>
        <Card><p className="text-xs text-stone-500">Sudah Dibayar</p><p className="mt-1 text-xl font-bold">{invoice.paid}</p></Card>
        <Card><p className="text-xs text-stone-500">Sisa Tagihan</p><p className="mt-1 text-xl font-bold">{invoice.balance}</p></Card>
        <Card><p className="text-xs text-stone-500">Denda</p><p className="mt-1 text-xl font-bold">{invoice.penaltyAmount}</p></Card>
      </div>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-bold">Informasi Invoice</h2><p className="mt-1 text-sm text-stone-500">Diterbitkan {invoice.issueDate} · Jatuh tempo {invoice.dueDate}</p></div><span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold capitalize">{invoice.status}</span></div>
        <div className="mt-4 overflow-x-auto"><table className="w-full text-sm"><thead className="text-xs text-stone-500"><tr><th className="py-2 text-left">Deskripsi</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Jumlah</th></tr></thead><tbody>{invoice.items.map((item) => <tr key={item.id} className="border-t border-stone-100"><td className="py-3">{item.description}</td><td className="py-3 text-right">{item.quantity}</td><td className="py-3 text-right font-medium">{item.total}</td></tr>)}</tbody><tfoot className="border-t border-stone-200"><tr><td colSpan={2} className="py-2 text-right text-stone-500">Subtotal</td><td className="py-2 text-right">{invoice.subtotal}</td></tr><tr><td colSpan={2} className="py-2 text-right text-stone-500">Diskon</td><td className="py-2 text-right">− {invoice.discount}</td></tr><tr><td colSpan={2} className="py-2 text-right text-stone-500">Denda</td><td className="py-2 text-right">{invoice.penaltyAmount}</td></tr><tr className="font-bold"><td colSpan={2} className="py-3 text-right">Total</td><td className="py-3 text-right">{invoice.total}</td></tr></tfoot></table></div>
      </Card>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-bold">Riwayat Pembayaran</h2><p className="mt-1 text-xs text-stone-500">Pembayaran yang dialokasikan ke invoice ini, termasuk pengembalian dana.</p></div>
          <Link to="/pembayaran" className="text-sm font-semibold text-emerald-700 hover:underline">Lihat semua pembayaran</Link>
        </div>
        {invoice.payments.length === 0 ? <p className="py-6 text-sm text-stone-500">Belum ada pembayaran yang dialokasikan ke invoice ini.</p> : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-xs text-stone-500"><tr><th className="py-3 text-left">Pembayaran</th><th className="py-3 text-left">Tanggal</th><th className="py-3 text-left">Metode</th><th className="py-3 text-right">Dialokasikan</th><th className="py-3 text-right">Direfund</th><th className="py-3 text-left">Status</th></tr></thead>
              <tbody>{invoice.payments.map((payment) => (
                <tr key={payment.id} className="border-t border-stone-100 align-top">
                  <td className="py-3 font-semibold">{payment.number}</td><td className="py-3 whitespace-nowrap">{payment.paidAt}</td>
                  <td className="py-3 capitalize">{payment.method.replaceAll("_", " ")}</td><td className="py-3 text-right font-medium">{payment.amount}</td><td className="py-3 text-right">{payment.refunded}</td>
                  <td className="py-3"><Badge tone={payment.status === "success" ? "mint" : payment.status === "refunded" ? "blush" : "neutral"}>{payment.status}</Badge></td>
                </tr>
              ))}</tbody>
            </table>
            {invoice.payments.some((payment) => payment.refunds.length > 0) && (
              <div className="mt-4 space-y-3 border-t border-stone-100 pt-4">
                <h3 className="text-sm font-bold">Riwayat Refund</h3>
                {invoice.payments.flatMap((payment) => payment.refunds.map((refund) => (
                  <div key={refund.id} className="rounded-2xl border border-stone-200 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{payment.number} · {refund.amount}</span><Badge tone={refund.status === "succeeded" ? "mint" : refund.status === "failed" || refund.status === "rejected" ? "blush" : "cream"}>{refund.status.replaceAll("_", " ")}</Badge></div>
                    <p className="mt-1 text-xs text-stone-500">Diajukan {refund.createdAt}{refund.bankConfirmedAt !== "—" ? ` · Dikonfirmasi ${refund.bankConfirmedAt}` : ""}</p>
                    <p className="mt-2 text-sm">{refund.reason}</p>
                    {refund.failureReason && <p className="mt-1 text-xs text-rose-600">{refund.failureReason}</p>}
                  </div>
                )))}
              </div>
            )}
          </div>
        )}
      </Card>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">Riwayat Denda Keterlambatan</h2><p className="mt-1 text-xs text-stone-500">Denda satu kali, tidak berbunga majemuk, dihitung dari sisa pokok setelah pembayaran.</p></div><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">{invoice.penalties.length} catatan</span></div>
        {invoice.penalties.length === 0 ? <p className="py-6 text-sm text-stone-500">Belum ada denda yang dinilai untuk invoice ini.</p> : <div className="mt-4 space-y-4">{invoice.penalties.map((penalty) => (
          <div key={penalty.id} className="rounded-2xl border border-stone-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-lg font-bold">{penalty.amount}</p><p className="mt-1 text-xs text-stone-500">Dinilai {penalty.assessedAt} · Jatuh tempo {penalty.dueDate}</p></div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${penalty.status === "assessed" ? "bg-amber-100 text-amber-800" : "bg-stone-100 text-stone-600"}`}>{penalty.status === "assessed" ? "Aktif" : "Dibatalkan"}</span></div>
            <div className="mt-3 grid gap-2 text-xs text-stone-600 sm:grid-cols-3"><p>Pokok saat penilaian: <strong>{penalty.principal}</strong></p><p>Metode: <strong>{penalty.feeType === "percent" ? `${penalty.feeValue}%` : penalty.feeValue}</strong></p><p>Grace period: <strong>{penalty.graceDays} hari</strong></p></div>
            {penalty.status === "reversed" && <p className="mt-3 rounded-xl bg-stone-50 p-3 text-sm text-stone-600">Dibatalkan {penalty.reversedAt}. Alasan: {penalty.reason}</p>}
            {penalty.status === "assessed" && canReverse && <Form method="post" className="mt-4 grid gap-3 border-t border-stone-100 pt-4 sm:grid-cols-[1fr_auto]"><input type="hidden" name="penaltyId" value={penalty.id}/><Field label="Alasan pembatalan" hint="Wajib minimal 5 karakter."><Input name="reason" minLength={5} maxLength={500} placeholder="Contoh: denda tidak sesuai kebijakan..." required /></Field><div className="flex items-end"><Button type="submit" variant="danger" loading={busy}>Batalkan Denda</Button></div></Form>}
          </div>
        ))}</div>}
      </Card>
    </div>
  );
}
