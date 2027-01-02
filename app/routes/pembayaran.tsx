import { Form, Link, redirect } from "react-router";
import type { Prisma } from "../generated/prisma/client.js";
import { PageHeader } from "../components/page-header";
import { Badge, Button, Card, EmptyState, Input } from "../components/ui";
import { ServerPagination } from "../components/ui/server-pagination";
import { requirePermission } from "../lib/auth.server";
import { prisma } from "../lib/db.server";
import type { Route } from "./+types/pembayaran";

const PAGE_SIZES = [10, 20, 50] as const;
const PAYMENT_STATUS: Record<string, string> = {
  pending: "Menunggu",
  success: "Berhasil",
  failed: "Gagal",
  expired: "Kedaluwarsa",
  refunded: "Direfund",
};
function money(value: string | number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value));
}
function dateTime(value: Date | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(value);
}

export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requirePermission(request, "payments.view");
  const url = new URL(request.url);
  const params = url.searchParams;
  const search = (params.get("search") ?? "").trim().slice(0, 100);
  const status = params.get("status") ?? "all";
  const page = Math.max(1, Math.trunc(Number(params.get("page"))) || 1);
  const pageSize = PAGE_SIZES.find((size) => size === Number(params.get("pageSize"))) ?? 10;
  const where: Prisma.PaymentWhereInput = {
    organizationId: auth.organization.id,
    ...(status !== "all" && Object.hasOwn(PAYMENT_STATUS, status) ? { status: status as Prisma.PaymentWhereInput["status"] } : {}),
    ...(search ? { OR: [
      { paymentNumber: { contains: search, mode: "insensitive" as const } },
      { resident: { fullName: { contains: search, mode: "insensitive" as const } } },
      { resident: { phone: { contains: search, mode: "insensitive" as const } } },
    ] } : {}),
  };
  const paymentInclude = {
    resident: { select: { fullName: true, phone: true } },
    allocations: { include: { invoice: { select: { id: true, invoiceNumber: true } } } },
    refunds: { orderBy: { createdAt: "desc" } },
    gatewayTransactions: { where: { provider: "midtrans" }, orderBy: { createdAt: "desc" }, take: 1 },
  } satisfies Prisma.PaymentInclude;
  const [total, payments, summary] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      include: paymentInclude,
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.payment.aggregate({
      where: { organizationId: auth.organization.id, status: "success" },
      _count: { _all: true },
      _sum: { amount: true },
    }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (page > totalPages) {
    params.set("page", String(totalPages));
    throw redirect(`/pembayaran?${params.toString()}`);
  }
  return {
    payments: payments.map((payment) => ({
      id: payment.id,
      number: payment.paymentNumber,
      resident: payment.resident.fullName,
      phone: payment.resident.phone,
      method: payment.method,
      status: payment.status,
      amount: money(payment.amount.toString()),
      unallocated: money(payment.unallocatedAmount.toString()),
      paidAt: dateTime(payment.paidAt),
      createdAt: dateTime(payment.createdAt),
      invoices: payment.allocations.map((allocation) => ({ id: allocation.invoice.id, number: allocation.invoice.invoiceNumber, amount: money(allocation.amount.toString()), refunded: money(allocation.refundedAmount.toString()) })),
      refunds: payment.refunds.map((refund) => ({ id: refund.id, amount: money(refund.amount.toString()), status: refund.status })),
      gatewayStatus: payment.gatewayTransactions[0]?.status ?? null,
    })),
    filters: { search, status, pageSize: String(pageSize) },
    pagination: { page, pageSize, total, totalPages },
    summary: { successfulCount: summary._count._all, successfulAmount: money(summary._sum.amount?.toString() ?? "0") },
  };
}

export default function PaymentsPage({ loaderData }: Route.ComponentProps) {
  const { payments, filters, pagination, summary } = loaderData;
  const href = (patch: Record<string, string | number>) => {
    const next = new URLSearchParams({ ...filters, page: "1" });
    for (const [key, value] of Object.entries(patch)) next.set(key, String(value));
    return `/pembayaran?${next.toString()}`;
  };
  return (
    <div className="space-y-5">
      <PageHeader title="Pembayaran" description="Pantau transaksi pembayaran penghuni, alokasi invoice, dan status pengembalian dana." actions={<Link to="/refunds" className="btn-primary inline-flex h-11 items-center rounded-full px-5 text-sm font-semibold">Kelola Refund</Link>} />
      <section className="grid gap-4 sm:grid-cols-2">
        <Card className="dashboard-card dashboard-kpi kpi-blue"><p className="text-sm font-semibold text-slate-500">Transaksi Berhasil</p><p className="mt-3 text-3xl font-bold text-slate-900">{summary.successfulCount.toLocaleString("id-ID")}</p><p className="mt-2 text-xs text-slate-400">Seluruh transaksi sukses organisasi</p></Card>
        <Card className="dashboard-card dashboard-kpi kpi-green"><p className="text-sm font-semibold text-slate-500">Total Pembayaran Berhasil</p><p className="mt-3 break-words text-2xl font-bold text-slate-900">{summary.successfulAmount}</p><p className="mt-2 text-xs text-slate-400">Nilai transaksi sebelum refund</p></Card>
      </section>
      <section className="dashboard-card overflow-hidden rounded-3xl">
        <div className="border-b border-slate-100 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">Riwayat Transaksi</h2><p className="mt-1 text-sm text-slate-500">Daftar transaksi aktual, bukan daftar invoice.</p></div><Badge tone="neutral">{pagination.total.toLocaleString("id-ID")} transaksi</Badge></div>
          <Form method="get" className="mt-5 flex flex-col gap-3 sm:flex-row">
            <Input name="search" defaultValue={filters.search} placeholder="Cari nomor pembayaran, penghuni, telepon..." aria-label="Cari pembayaran" className="sm:max-w-md" />
            <select name="status" defaultValue={filters.status} className="h-11 rounded-full border border-slate-200 bg-white px-4 text-sm">
              <option value="all">Semua status</option>
              {Object.entries(PAYMENT_STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <input type="hidden" name="pageSize" value={filters.pageSize} />
            <Button type="submit" className="px-6">Cari</Button>
            <Link to="/pembayaran" className="inline-flex h-11 items-center justify-center rounded-full px-4 text-sm font-semibold text-slate-500 hover:bg-slate-100">Reset</Link>
          </Form>
        </div>
        {payments.length === 0 ? <EmptyState title="Transaksi tidak ditemukan" description="Belum ada transaksi yang sesuai dengan pencarian atau filter." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-sm">
              <thead className="bg-slate-50/90 text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-4 text-left">Pembayaran</th><th className="px-5 py-4 text-left">Penghuni</th><th className="px-5 py-4 text-left">Tanggal</th><th className="px-5 py-4 text-left">Metode</th><th className="px-5 py-4 text-right">Nominal</th><th className="px-5 py-4 text-left">Invoice / Alokasi</th><th className="px-5 py-4 text-left">Status</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((payment) => (
                  <tr key={payment.id} className="align-top transition hover:bg-slate-50/80">
                    <td className="px-5 py-4"><p className="font-bold text-slate-800">{payment.number}</p><p className="mt-1 text-xs text-slate-400">Dibuat {payment.createdAt}</p></td>
                    <td className="px-5 py-4"><p className="font-semibold">{payment.resident}</p><p className="mt-1 text-xs text-slate-500">{payment.phone ?? "—"}</p></td>
                    <td className="whitespace-nowrap px-5 py-4">{payment.paidAt}</td>
                    <td className="px-5 py-4 capitalize">{payment.method.replaceAll("_", " ")}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-right font-semibold">{payment.amount}<p className="mt-1 text-xs font-normal text-slate-400">Belum dialokasikan: {payment.unallocated}</p></td>
                    <td className="px-5 py-4"><div className="space-y-2">{payment.invoices.length === 0 ? <span className="text-xs text-slate-400">Belum dialokasikan</span> : payment.invoices.map((invoice) => <div key={invoice.id}><Link to={`/tagihan/${invoice.id}`} className="font-semibold text-emerald-700 hover:underline">{invoice.number}</Link><p className="text-xs text-slate-500">{invoice.amount} · Refund {invoice.refunded}</p></div>)}{payment.refunds.length > 0 && <p className="text-xs text-slate-500">{payment.refunds.length} permintaan refund</p>}</div></td>
                    <td className="px-5 py-4"><Badge tone={payment.status === "success" ? "mint" : payment.status === "refunded" ? "blush" : payment.status === "failed" ? "blush" : "cream"} dot>{PAYMENT_STATUS[payment.status] ?? payment.status}</Badge>{payment.gatewayStatus && <p className="mt-1 text-xs text-slate-400">Midtrans: {payment.gatewayStatus}</p>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-slate-100 px-5 py-4 sm:px-6"><ServerPagination page={pagination.page} pageSize={pagination.pageSize} total={pagination.total} totalPages={pagination.totalPages} itemLabel="transaksi" hrefFor={(patch) => href(patch)} /></div>
      </section>
    </div>
  );
}
