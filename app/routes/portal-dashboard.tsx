import { Link } from "react-router";
import type { Route } from "./+types/portal-dashboard";
import { requireResidentPortalSession } from "../lib/portal-session.server";
import { prisma } from "../lib/db.server";

function money(value: string | number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value));
}
function dateOnly(value: Date) {
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(value);
}

export async function loader({ request }: Route.LoaderArgs) {
  const { resident } = await requireResidentPortalSession(request);
  const invoices = await prisma.invoice.findMany({
    where: {
      rental: {
        organizationId: resident.organizationId,
        residents: { some: { residentId: resident.id, status: "active" } },
      },
      status: { notIn: ["draft", "cancelled"] },
    },
    include: {
      rental: {
        include: {
          property: { select: { name: true } },
          room: { select: { code: true, name: true } },
        },
      },
    },
    orderBy: [{ dueDate: "desc" }, { createdAt: "desc" }],
    take: 50,
  });
  const outstanding = invoices.reduce((sum, invoice) =>
    sum + Math.max(0, Number(invoice.totalAmount.toString()) - Number(invoice.paidAmount.toString())), 0);
  const payments = await prisma.payment.findMany({
    where: { residentId: resident.id, organizationId: resident.organizationId },
    include: { allocations: { include: { invoice: { select: { invoiceNumber: true } } } } },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  return {
    resident,
    payments: payments.map((payment) => ({
      id: payment.id, number: payment.paymentNumber, method: payment.method,
      amount: money(payment.amount.toString()), status: payment.status,
      createdAt: new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(payment.createdAt),
      invoices: payment.allocations.map((allocation) => allocation.invoice.invoiceNumber),
    })),
    invoices: invoices.map((invoice) => ({
      id: invoice.id, number: invoice.invoiceNumber, status: invoice.status,
      dueDate: dateOnly(invoice.dueDate),
      total: money(invoice.totalAmount.toString()),
      paid: money(invoice.paidAmount.toString()),
      balance: Math.max(0, Number(invoice.totalAmount.toString()) - Number(invoice.paidAmount.toString())),
      balanceLabel: money(Math.max(0, Number(invoice.totalAmount.toString()) - Number(invoice.paidAmount.toString()))),
      property: invoice.rental.property.name,
      room: invoice.rental.room.name ?? invoice.rental.room.code,
    })),
    summary: { outstanding: money(outstanding), openCount: invoices.filter((invoice) => !["paid"].includes(invoice.status)).length },
  };
}

export default function ResidentPortalDashboard({ loaderData }: Route.ComponentProps) {
  const { resident, invoices, payments, summary } = loaderData;
  return (
    <main className="min-h-screen bg-slate-50 pb-10">
      <header className="bg-emerald-800 px-5 pb-8 pt-7 text-white">
        <div className="mx-auto max-w-lg">
          <div className="flex items-center justify-between">
            <div><p className="text-xs text-emerald-100">PORTAL PENGHUNI</p><p className="mt-1 text-lg font-bold">Halo, {resident.fullName}</p></div>
            <div className="flex items-center gap-2"><Link to="/portal/akun" className="rounded-full border border-white/30 px-3 py-2 text-xs font-semibold">Akun</Link><form action="/portal/logout" method="post"><button className="rounded-full border border-white/30 px-3 py-2 text-xs font-semibold">Keluar</button></form></div>
          </div>
          <div className="mt-6 rounded-2xl bg-white/10 p-4">
            <p className="text-sm text-emerald-100">Total sisa tagihan</p>
            <p className="mt-1 text-3xl font-bold">{summary.outstanding}</p>
            <p className="mt-2 text-xs text-emerald-100">{summary.openCount} tagihan belum lunas</p>
          </div>
        </div>
      </header>
      <section className="mx-auto max-w-lg space-y-4 px-4 pt-5">
        <div className="flex items-center justify-between"><h2 className="text-base font-bold text-slate-900">Tagihan Saya</h2><span className="text-xs text-slate-500">{invoices.length} invoice</span></div>
        {invoices.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center"><p className="font-semibold text-slate-800">Belum ada tagihan</p><p className="mt-1 text-sm text-slate-500">Tagihan Anda akan muncul di halaman ini.</p></div>
        ) : invoices.map((invoice) => (
          <Link key={invoice.id} to={`/portal/tagihan/${invoice.id}`} className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm active:scale-[0.99]">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-sm font-bold text-slate-900">{invoice.number}</p><p className="mt-1 text-xs text-slate-500">{invoice.property} · {invoice.room}</p></div>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${invoice.status === "paid" ? "bg-emerald-50 text-emerald-700" : invoice.status === "overdue" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>{invoice.status === "paid" ? "Lunas" : invoice.status === "overdue" ? "Terlambat" : invoice.status === "partial" ? "Sebagian" : "Belum lunas"}</span>
            </div>
            <div className="mt-4 flex items-end justify-between border-t border-slate-100 pt-3">
              <div><p className="text-[11px] text-slate-500">Jatuh tempo {invoice.dueDate}</p><p className="mt-1 text-xs text-slate-500">Total {invoice.total}</p></div>
              <div className="text-right"><p className="text-[11px] text-slate-500">Sisa</p><p className="text-lg font-bold text-emerald-800">{invoice.balanceLabel}</p></div>
            </div>
          </Link>
        ))}
        <div className="pt-3">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-base font-bold text-slate-900">Riwayat Pembayaran</h2><span className="text-xs text-slate-500">10 transaksi terakhir</span></div>
          {payments.length === 0 ? <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-500">Belum ada riwayat pembayaran.</p> : payments.map((payment) => (
            <Link key={payment.id} to={`/portal/pembayaran/${payment.id}`} className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
              <span><span className="block text-sm font-semibold text-slate-800">{payment.number}</span><span className="mt-1 block text-xs text-slate-500">{payment.method.replaceAll("_", " ")} · {payment.createdAt}</span></span>
              <span className="text-right"><span className="block text-sm font-bold text-slate-800">{payment.amount}</span><span className={`text-[11px] font-semibold ${payment.status === "success" ? "text-emerald-700" : "text-amber-700"}`}>{payment.status === "success" ? "Berhasil" : payment.status === "pending" ? "Menunggu" : payment.status}</span></span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
