import { randomUUID } from "node:crypto";
import { Form, Link, redirect, useActionData, useNavigation } from "react-router";
import type { Route } from "./+types/portal-invoice";
import { requireResidentPortalSession } from "../lib/portal-session.server";
import { prisma } from "../lib/db.server";
import { createMidtransCorePayment, type MidtransCorePaymentMethod } from "../modules/billing/integrations/midtrans/midtrans.server";

function money(value: string | number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value));
}

const methods: Array<{ value: MidtransCorePaymentMethod; label: string; description: string }> = [
  { value: "bca", label: "BCA Virtual Account", description: "Bayar melalui ATM, mobile banking, atau internet banking BCA." },
  { value: "bni", label: "BNI Virtual Account", description: "Bayar melalui kanal pembayaran BNI." },
  { value: "bri", label: "BRI Virtual Account", description: "Bayar melalui BRImo, ATM, atau kanal BRI." },
  { value: "qris", label: "QRIS", description: "Scan kode QR menggunakan aplikasi pembayaran yang mendukung QRIS." },
];

export async function loader({ request, params }: Route.LoaderArgs) {
  const { resident } = await requireResidentPortalSession(request);
  const invoice = await prisma.invoice.findFirst({
    where: {
      id: params.invoiceId,
      rental: { organizationId: resident.organizationId, residents: { some: { residentId: resident.id, status: "active" } } },
    },
    include: {
      items: { orderBy: { createdAt: "asc" } },
      rental: { include: { property: { select: { name: true } }, room: { select: { code: true, name: true } } } },
    },
  });
  if (!invoice || ["draft", "cancelled"].includes(invoice.status)) throw new Response("Tagihan tidak ditemukan.", { status: 404 });
  const balance = Math.max(0, Number(invoice.totalAmount.toString()) - Number(invoice.paidAmount.toString()));
  return {
    residentName: resident.fullName,
    invoice: {
      id: invoice.id, number: invoice.invoiceNumber, status: invoice.status,
      property: invoice.rental.property.name, room: invoice.rental.room.name ?? invoice.rental.room.code,
      total: money(invoice.totalAmount.toString()), paid: money(invoice.paidAmount.toString()),
      balance, balanceLabel: money(balance),
      items: invoice.items.map((item) => ({ id: item.id, description: item.description, amount: money(item.totalPrice.toString()) })),
    },
    idempotencyKey: randomUUID(),
    methods,
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const { resident } = await requireResidentPortalSession(request);
  const form = await request.formData();
  const method = String(form.get("method") ?? "");
  if (!methods.some((item) => item.value === method)) return { error: "Metode pembayaran tidak valid." };
  const amountValue = String(form.get("amount") ?? "").trim();
  const amount = amountValue ? Number(amountValue) : undefined;
  try {
    const result = await createMidtransCorePayment({
      invoiceId: params.invoiceId,
      organizationId: resident.organizationId,
      residentId: resident.id,
      idempotencyKey: String(form.get("idempotencyKey") ?? ""),
      method: method as MidtransCorePaymentMethod,
      requestedAmount: amount,
    });
    if (!result?.paymentId) {
      return { error: "Transaksi belum dapat dibuat atau sedang diverifikasi. Periksa status tagihan sebelum mencoba kembali." };
    }
    return redirect(`/portal/pembayaran/${result.paymentId}`);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Pembayaran tidak dapat dibuat." };
  }
}

export default function ResidentPortalInvoice({ loaderData }: Route.ComponentProps) {
  const { invoice, methods: paymentMethods, idempotencyKey } = loaderData;
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  return (
    <main className="min-h-screen bg-slate-50 pb-10">
      <header className="bg-emerald-800 px-5 pb-6 pt-6 text-white"><div className="mx-auto max-w-lg"><Link to="/portal" className="text-xs text-emerald-100">← Kembali ke tagihan</Link><p className="mt-4 text-xs text-emerald-100">DETAIL TAGIHAN</p><h1 className="mt-1 text-xl font-bold">{invoice.number}</h1><p className="mt-1 text-xs text-emerald-100">{invoice.property} · {invoice.room}</p></div></header>
      <section className="mx-auto max-w-lg space-y-4 px-4 pt-5">
        {result?.error && <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{result.error}</div>}
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Sisa tagihan</p><p className="mt-1 text-3xl font-bold text-emerald-800">{invoice.balanceLabel}</p>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-sm"><div><p className="text-xs text-slate-500">Total invoice</p><p className="mt-1 font-semibold">{invoice.total}</p></div><div><p className="text-xs text-slate-500">Sudah dibayar</p><p className="mt-1 font-semibold">{invoice.paid}</p></div></div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="font-bold text-slate-900">Rincian tagihan</h2>
          {invoice.items.map((item) => <div key={item.id} className="flex justify-between gap-3 border-b border-slate-100 py-3 text-sm last:border-0"><span className="text-slate-600">{item.description}</span><span className="whitespace-nowrap font-semibold">{item.amount}</span></div>)}
        </div>
        {invoice.balance > 0 ? (
          <Form method="post" className="space-y-3">
            <input type="hidden" name="idempotencyKey" value={idempotencyKey}/>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h2 className="font-bold text-slate-900">Pilih metode pembayaran</h2>
              <div className="mt-3 space-y-2">
                {paymentMethods.map((method, index) => <label key={method.value} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50">
                  <input type="radio" name="method" value={method.value} defaultChecked={index === 0} className="mt-1 accent-emerald-700"/>
                  <span><span className="block text-sm font-semibold text-slate-900">{method.label}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{method.description}</span></span>
                </label>)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <label className="block text-sm font-semibold text-slate-800">Nominal pembayaran (IDR)<input name="amount" type="number" min="1" max={invoice.balance} step="1" placeholder={String(invoice.balance)} className="mt-2 h-12 w-full rounded-xl border border-slate-300 px-3 text-base" /></label>
              <p className="mt-1 text-xs text-slate-500">Kosongkan untuk membayar seluruh sisa tagihan. Pembayaran sebagian diperbolehkan.</p>
            </div>
            <button disabled={busy} className="h-12 w-full rounded-xl bg-emerald-700 font-semibold text-white disabled:opacity-60">{busy ? "Membuat transaksi..." : "Lanjutkan Pembayaran"}</button>
          </Form>
        ) : <div className="rounded-2xl bg-emerald-50 p-4 text-center text-sm font-semibold text-emerald-800">Tagihan ini sudah lunas.</div>}
      </section>
    </main>
  );
}
