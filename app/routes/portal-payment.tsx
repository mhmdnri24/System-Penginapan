import { useState } from "react";
import type { Route } from "./+types/portal-payment";
import { requireResidentPortalSession } from "../lib/portal-session.server";
import { prisma } from "../lib/db.server";

function money(value: string | number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value));
}
function dateTime(value: Date | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(value);
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { resident } = await requireResidentPortalSession(request);
  const payment = await prisma.payment.findFirst({
    where: { id: params.paymentId, residentId: resident.id, organizationId: resident.organizationId },
    include: {
      gatewayTransactions: { where: { provider: "midtrans" }, orderBy: { createdAt: "desc" }, take: 1 },
      allocations: { include: { invoice: { select: { id: true, invoiceNumber: true } } } },
    },
  });
  if (!payment) throw new Response("Transaksi tidak ditemukan.", { status: 404 });
  const gateway = payment.gatewayTransactions[0];
  const raw = gateway?.rawResponse && typeof gateway.rawResponse === "object" && !Array.isArray(gateway.rawResponse)
    ? gateway.rawResponse as Record<string, unknown>
    : {};
  const bank = typeof raw.bank === "string" ? raw.bank.toUpperCase() : null;
  const vaNumber = typeof raw.vaNumber === "string" ? raw.vaNumber : null;
  const isQris = payment.method === "qris";
  return {
    payment: {
      id: payment.id, number: payment.paymentNumber, amount: money(payment.amount.toString()),
      method: payment.method === "cash" ? "Cash" : isQris ? "QRIS" : payment.method === "virtual_account" ? (bank ? `${bank} Virtual Account` : "Virtual Account") : payment.method.replaceAll("_", " "),
      status: payment.status, gatewayStatus: gateway?.status ?? null,
      vaNumber, qrImage: isQris && typeof raw.qrCodeUrl === "string" ? `/portal/pembayaran/${payment.id}/qr` : null,
      expiresAt: dateTime(gateway?.expiresAt ?? null),
      invoices: payment.allocations.map((allocation) => ({ id: allocation.invoice.id, number: allocation.invoice.invoiceNumber })),
    },
  };
}

export default function ResidentPortalPayment({ loaderData }: Route.ComponentProps) {
  const { payment } = loaderData;
  const [copied, setCopied] = useState(false);
  async function copyVaNumber() {
    if (!payment.vaNumber) return;
    try {
      await navigator.clipboard.writeText(payment.vaNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const field = document.createElement("textarea");
      field.value = payment.vaNumber;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      const success = document.execCommand("copy");
      field.remove();
      setCopied(success);
      if (success) window.setTimeout(() => setCopied(false), 2000);
    }
  }
  const successful = payment.status === "success";
  const unknown = payment.gatewayStatus === "unknown" || payment.gatewayStatus === "creating";
  const backHref = payment.invoices[0]?.id ? `/portal/tagihan/${payment.invoices[0].id}` : "/portal";
  const backLabel = payment.invoices[0]?.id ? "Kembali ke tagihan" : "Kembali ke portal";
  return (
    <main className="min-h-screen bg-slate-50 pb-10">
      <header className="bg-emerald-800 px-5 pb-6 pt-6 text-white"><div className="mx-auto max-w-lg"><a href={backHref} className="inline-flex min-h-10 items-center text-sm font-medium text-emerald-100">← {backLabel}</a><p className="mt-4 text-xs text-emerald-100">INSTRUKSI PEMBAYARAN</p><h1 className="mt-1 text-xl font-bold">{payment.number}</h1></div></header>
      <section className="mx-auto max-w-lg space-y-4 px-4 pt-5">
        <div className={`rounded-2xl p-4 ${successful ? "bg-emerald-50 text-emerald-800" : unknown ? "bg-amber-50 text-amber-800" : "border border-slate-200 bg-white text-slate-800"}`}>
          <p className="text-sm font-semibold">{successful ? "Pembayaran berhasil" : unknown ? "Pembayaran sedang diverifikasi" : payment.status === "expired" || payment.status === "failed" ? "Transaksi tidak berhasil" : "Menunggu pembayaran"}</p>
          <p className="mt-1 text-2xl font-bold">{payment.amount}</p>
          <p className="mt-1 text-xs opacity-75">{payment.method} · {payment.number}</p>
        </div>
        {unknown ? (
          <div className="rounded-2xl border border-amber-200 bg-white p-4 text-sm leading-6 text-slate-600">Kami sedang memastikan status transaksi ke Midtrans. Jangan membuat transaksi baru atau membayar ulang. Muat ulang halaman ini beberapa saat lagi.</div>
        ) : !successful && payment.vaNumber ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center">
            <p className="text-sm font-semibold text-slate-700">Nomor Virtual Account</p>
            <p className="mt-3 break-all text-2xl font-bold tracking-wider text-slate-900">{payment.vaNumber}</p>
            <p className="mt-3 text-xs text-slate-500">Transfer tepat sesuai nominal di atas melalui kanal pembayaran {payment.method.replace(" Virtual Account", "")}.</p>
            <button type="button" onClick={copyVaNumber} className="mt-4 rounded-xl border border-emerald-700 px-4 py-2 text-sm font-semibold text-emerald-800">{copied ? "Nomor VA tersalin" : "Salin Nomor VA"}</button>
          </div>
        ) : !successful && payment.qrImage ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center">
            <p className="font-semibold text-slate-800">Scan QRIS untuk membayar</p>
            <img src={payment.qrImage} alt="Kode QRIS pembayaran" className="mx-auto mt-4 aspect-square w-64 max-w-full rounded-xl object-contain" />
            <p className="mt-3 text-xs leading-5 text-slate-500">Gunakan aplikasi mobile banking atau dompet digital yang mendukung QRIS. Pastikan nominal sesuai sebelum konfirmasi.</p>
          </div>
        ) : !successful ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Instruksi pembayaran belum tersedia. Hubungi admin dan jangan melakukan pembayaran ulang.</div>
        ) : null}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
          <div className="flex justify-between gap-3"><span className="text-slate-500">Batas pembayaran</span><span className="text-right font-medium">{payment.expiresAt}</span></div>
          <div className="mt-3 flex justify-between gap-3"><span className="text-slate-500">Status</span><span className="font-semibold capitalize">{payment.status === "success" ? "Berhasil" : payment.status === "pending" ? "Menunggu" : payment.status}</span></div>
          <div className="mt-3 flex justify-between gap-3"><span className="text-slate-500">Invoice</span><span className="text-right font-medium">{payment.invoices.map((invoice) => invoice.number).join(", ") || "—"}</span></div>
        </div>
        {!successful && <a href={`/portal/pembayaran/${payment.id}`} className="block rounded-xl border border-emerald-700 py-3 text-center text-sm font-semibold text-emerald-800">Perbarui Status</a>}
        <a href={backHref} className="block rounded-xl bg-emerald-700 py-3 text-center text-sm font-semibold text-white">{backLabel}</a>
      </section>
    </main>
  );
}
