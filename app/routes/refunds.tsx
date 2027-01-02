import { randomUUID } from "node:crypto";
import { Form, redirect, useActionData } from "react-router";
import { PageHeader } from "../components/page-header";
import { requirePermission } from "../lib/auth.server";
import { prisma } from "../lib/db.server";
import { decidePaymentRefund, requestPaymentRefund } from "../modules/billing/services/payment-refund.server";
import type { Route } from "./+types/refunds";

function money(value: string | number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value));
}
const statusLabel: Record<string, string> = {
  pending_approval: "Menunggu Persetujuan",
  rejected: "Ditolak",
  submitting: "Mengirim ke Midtrans",
  pending_confirmation: "Menunggu Konfirmasi Bank",
  succeeded: "Refund Selesai",
  failed: "Gagal",
  needs_review: "Perlu Pemeriksaan",
};

export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requirePermission(request, "payments.view");
  const [refunds, payments] = await Promise.all([
    prisma.refundRequest.findMany({
      where: { organizationId: auth.organization.id },
      include: {
        payment: { select: { paymentNumber: true, resident: { select: { fullName: true } } } },
        requestedBy: { select: { name: true } },
        approvedBy: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.payment.findMany({
      where: { organizationId: auth.organization.id, method: "midtrans", status: "success" },
      include: {
        gatewayTransactions: { where: { provider: "midtrans" }, take: 1 },
        allocations: { include: { invoice: { select: { invoiceNumber: true } } } },
        resident: { select: { fullName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);
  return {
    canRefund: auth.permissions.includes("payments.refund"),
    currentUserId: auth.user.id,
    payments: payments.filter((p) => p.gatewayTransactions[0]?.externalTransactionId && p.allocations.length > 0)
      .map((p) => ({
        id: p.id, paymentNumber: p.paymentNumber, resident: p.resident.fullName,
        amount: p.amount.toString(), invoice: p.allocations.map((a) => a.invoice.invoiceNumber).join(", "),
        idempotencyKey: `refund-${randomUUID()}`,
      })),
    refunds: refunds.map((r) => ({
      id: r.id, requestedById: r.requestedById, paymentNumber: r.payment.paymentNumber, resident: r.payment.resident.fullName,
      amount: money(r.amount.toString()), reason: r.reason, status: r.status,
      statusLabel: statusLabel[r.status] ?? r.status, requestedBy: r.requestedBy.name,
      approvedBy: r.approvedBy?.name ?? "—", refundKey: r.refundKey,
      createdAt: r.createdAt.toISOString(), failureReason: r.failureReason,
    })),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const auth = await requirePermission(request, "payments.refund");
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const userAgent = request.headers.get("user-agent") ?? null;
  try {
    if (intent === "request") {
      await requestPaymentRefund({
        organizationId: auth.organization.id, paymentId: String(form.get("paymentId") ?? ""),
        requestedById: auth.user.id, amount: String(form.get("amount") ?? ""),
        reason: String(form.get("reason") ?? ""), idempotencyKey: String(form.get("idempotencyKey") ?? ""),
        ipAddress, userAgent,
      });
    } else if (intent === "approve" || intent === "reject") {
      await decidePaymentRefund({
        refundId: String(form.get("refundId") ?? ""), organizationId: auth.organization.id,
        approverId: auth.user.id, decision: intent,
        reason: String(form.get("reason") ?? ""), ipAddress, userAgent,
      });
    } else {
      return Response.json({ error: "Aksi refund tidak dikenal." }, { status: 400 });
    }
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Proses refund gagal." }, { status: 400 });
  }
  return redirect("/refunds");
}

export default function RefundsPage({ loaderData }: Route.ComponentProps) {
  const { refunds, payments, canRefund, currentUserId } = loaderData;
  const actionData = useActionData<{ error: string }>();
  return (
    <>
      <PageHeader title="Refund Pembayaran" description="Ajukan, setujui, dan pantau pengembalian dana pembayaran Midtrans." />
      {actionData?.error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{actionData.error}</div>}
      {canRefund && (
        <section className="raised rounded-3xl p-5 mb-6">
          <h2 className="font-bold mb-3">Buat Permintaan Refund</h2>
          {payments.length === 0 ? <p className="text-sm text-stone-500">Tidak ada pembayaran Midtrans sukses dengan alokasi invoice yang dapat direfund.</p> : (
            <div className="grid gap-3">
              {payments.map((payment) => (
                <Form key={payment.id} method="post" className="grid md:grid-cols-[1.3fr_1fr_1fr_2fr_auto] gap-3 items-end border-b border-stone-200/70 pb-4">
                  <input type="hidden" name="intent" value="request" />
                  <input type="hidden" name="paymentId" value={payment.id} />
                  <input type="hidden" name="idempotencyKey" value={payment.idempotencyKey} />
                  <div><p className="text-sm font-semibold">{payment.paymentNumber}</p><p className="text-xs text-stone-500">{payment.resident} · {payment.invoice}</p><p className="text-xs text-stone-500">Dibayar {money(payment.amount)}</p></div>
                  <label className="text-xs text-stone-600">Nominal refund<input name="amount" type="number" min="1" step="1" max={payment.amount} required className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" /></label>
                  <label className="text-xs text-stone-600 md:col-span-2">Alasan refund<input name="reason" minLength={5} maxLength={500} required className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" /></label>
                  <button className="rounded-xl bg-stone-900 text-white px-4 py-2 text-sm font-semibold">Ajukan</button>
                </Form>
              ))}
            </div>
          )}
        </section>
      )}
      <section className="raised rounded-3xl overflow-hidden">
        <div className="p-5 border-b border-stone-200/70"><h2 className="font-bold">Riwayat & Persetujuan Refund</h2><p className="text-xs text-stone-500 mt-1">{refunds.length} permintaan terbaru</p></div>
        {refunds.length === 0 ? <p className="p-10 text-center text-sm text-stone-500">Belum ada permintaan refund.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="text-left p-4">Pembayaran</th><th className="text-left p-4">Nominal</th><th className="text-left p-4">Alasan</th><th className="text-left p-4">Status</th><th className="text-left p-4">Pengaju / Penyetuju</th><th className="text-left p-4">Aksi</th></tr></thead>
            <tbody>{refunds.map((refund) => <tr key={refund.id} className="border-t border-stone-200/60 align-top">
              <td className="p-4"><p className="font-semibold">{refund.paymentNumber}</p><p className="text-xs text-stone-500">{refund.resident}</p><p className="text-[11px] text-stone-400">{refund.refundKey}</p></td>
              <td className="p-4 font-semibold whitespace-nowrap">{refund.amount}</td><td className="p-4 min-w-48">{refund.reason}{refund.failureReason && <p className="text-xs text-rose-600 mt-1">{refund.failureReason}</p>}</td>
              <td className="p-4 whitespace-nowrap">{refund.statusLabel}</td><td className="p-4 text-xs">{refund.requestedBy}<br/>→ {refund.approvedBy}</td>
              <td className="p-4">{canRefund && refund.status === "pending_approval" && refund.requestedById !== currentUserId ? <div className="flex flex-col gap-2">
                <Form method="post"><input type="hidden" name="intent" value="approve"/><input type="hidden" name="refundId" value={refund.id}/><button className="rounded-lg bg-emerald-700 text-white px-3 py-2 text-xs">Setujui & Kirim</button></Form>
                <Form method="post" className="flex gap-1"><input type="hidden" name="intent" value="reject"/><input type="hidden" name="refundId" value={refund.id}/><input name="reason" required minLength={5} placeholder="Alasan penolakan" className="w-32 rounded-lg border px-2 py-1 text-xs"/><button className="rounded-lg border px-2 py-1 text-xs">Tolak</button></Form>
              </div> : refund.status === "pending_approval" && refund.requestedById === currentUserId ? "Menunggu persetujuan pengguna lain" : "—"}</td>
            </tr>)}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
