import { Form, Link, redirect } from "react-router";
import type { Route } from "./+types/invoices";
import type { Prisma } from "../generated/prisma/client.js";
import { PageHeader } from "../components/page-header";
import { Badge, Button, Card, EmptyState, Input } from "../components/ui";
import { ServerPagination } from "../components/ui/server-pagination";
import { requirePermission } from "../lib/auth.server";
import { prisma } from "../lib/db.server";

const PAGE_SIZES = [10, 20, 50] as const;
const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  unpaid: "Belum Dibayar",
  partial: "Dibayar Sebagian",
  paid: "Lunas",
  overdue: "Terlambat",
  cancelled: "Dibatalkan",
};
const STATUS_TONE: Record<string, "neutral" | "mint" | "cream" | "blush"> = {
  draft: "neutral",
  unpaid: "cream",
  partial: "cream",
  paid: "mint",
  overdue: "blush",
  cancelled: "neutral",
};

function money(value: string | number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value));
}
function dateOnly(value: Date | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(value);
}
function periodLabel(start: Date | null, endExclusive: Date | null) {
  if (!start || !endExclusive) return "—";
  const end = new Date(endExclusive);
  end.setUTCDate(end.getUTCDate() - 1);
  return `${dateOnly(start)} – ${dateOnly(end)}`;
}
function validDate(value: string | null) {
  if (!value || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requirePermission(request, "invoices.view");
  const url = new URL(request.url);
  const params = url.searchParams;
  const search = (params.get("search") ?? "").trim().slice(0, 100);
  const status = params.get("status") ?? "all";
  const propertyId = params.get("propertyId") ?? "all";
  const dateFrom = params.get("dateFrom") ?? "";
  const dateTo = params.get("dateTo") ?? "";
  const page = Math.max(1, Math.trunc(Number(params.get("page"))) || 1);
  const pageSize = PAGE_SIZES.find((size) => size === Number(params.get("pageSize"))) ?? 10;

  const baseWhere = { rental: { organizationId: auth.organization.id } };
  const and: Prisma.InvoiceWhereInput[] = [baseWhere];
  if (status !== "all" && Object.hasOwn(STATUS_LABEL, status)) and.push({ status: status as Prisma.InvoiceWhereInput["status"] });
  if (propertyId !== "all") and.push({ rental: { propertyId, organizationId: auth.organization.id } });
  const from = validDate(dateFrom);
  const to = validDate(dateTo);
  if (from) and.push({ dueDate: { gte: from } });
  if (to) {
    const exclusiveTo = new Date(to);
    exclusiveTo.setUTCDate(exclusiveTo.getUTCDate() + 1);
    and.push({ dueDate: { lt: exclusiveTo } });
  }
  if (search) {
    and.push({
      OR: [
        { invoiceNumber: { contains: search, mode: "insensitive" } },
        { rental: { residents: { some: { status: "active", resident: { fullName: { contains: search, mode: "insensitive" } } } } } },
        { rental: { property: { name: { contains: search, mode: "insensitive" } } } },
        { rental: { room: { OR: [{ code: { contains: search, mode: "insensitive" } }, { name: { contains: search, mode: "insensitive" } }] } } },
      ],
    });
  }
  const where = { AND: and };

  const [total, invoices, properties, summary] = await Promise.all([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where,
      include: {
        rental: {
          include: {
            property: { select: { name: true } },
            room: { select: { code: true, name: true } },
            residents: { where: { isPrimary: true, status: "active" }, include: { resident: { select: { fullName: true } } } },
          },
        },
      },
      orderBy: [{ dueDate: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.property.findMany({
      where: { organizationId: auth.organization.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.invoice.aggregate({
      where: { AND: [baseWhere, { status: { notIn: ["draft", "cancelled"] } }] },
      _count: { _all: true },
      _sum: { totalAmount: true, paidAmount: true },
    }),
  ]);

  const overdueWhere = { AND: [baseWhere, { status: "overdue" as const }] };
  const [overdueCount, overdueBalance] = await Promise.all([
    prisma.invoice.count({ where: overdueWhere }),
    prisma.invoice.aggregate({ where: overdueWhere, _sum: { totalAmount: true, paidAmount: true } }),
  ]);
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  if (page > lastPage) {
    params.set("page", String(lastPage));
    throw redirect(`/tagihan?${params.toString()}`);
  }

  return {
    invoices: invoices.map((invoice) => ({
      id: invoice.id,
      number: invoice.invoiceNumber,
      type: invoice.invoiceType,
      tenant: invoice.rental.residents[0]?.resident.fullName ?? "Penghuni belum ditentukan",
      property: invoice.rental.property.name,
      room: invoice.rental.room.name ?? invoice.rental.room.code,
      period: periodLabel(invoice.periodStart, invoice.periodEndExclusive),
      dueDate: dateOnly(invoice.dueDate),
      total: money(invoice.totalAmount.toString()),
      paid: money(invoice.paidAmount.toString()),
      balance: money(Math.max(0, Number(invoice.totalAmount.toString()) - Number(invoice.paidAmount.toString()))),
      penalty: money(invoice.penaltyAmount.toString()),
      status: invoice.status,
    })),
    properties,
    filters: { search, status, propertyId, dateFrom, dateTo, pageSize: String(pageSize) },
    pagination: { page, pageSize, total, totalPages: lastPage },
    summary: {
      totalInvoices: summary._count._all,
      billed: money(summary._sum.totalAmount?.toString() ?? "0"),
      collected: money(summary._sum.paidAmount?.toString() ?? "0"),
      outstanding: money(Math.max(0, Number(summary._sum.totalAmount?.toString() ?? "0") - Number(summary._sum.paidAmount?.toString() ?? "0"))),
      overdueCount,
      overdueBalance: money(Math.max(0, Number(overdueBalance._sum.totalAmount?.toString() ?? "0") - Number(overdueBalance._sum.paidAmount?.toString() ?? "0"))),
    },
  };
}

export default function InvoicesPage({ loaderData }: Route.ComponentProps) {
  const { invoices, properties, filters, pagination, summary } = loaderData;
  const href = (patch: Record<string, string | number>) => {
    const next = new URLSearchParams({ ...filters, page: "1" });
    for (const [key, value] of Object.entries(patch)) next.set(key, String(value));
    return `/tagihan?${next.toString()}`;
  };
  const stats = [
    { label: "Total Invoice", value: summary.totalInvoices.toLocaleString("id-ID"), note: "Seluruh invoice organisasi" },
    { label: "Nilai Tagihan", value: summary.billed, note: "Akumulasi nilai invoice" },
    { label: "Pembayaran Masuk", value: summary.collected, note: "Akumulasi pembayaran tercatat" },
    { label: "Sisa Tagihan", value: summary.outstanding, note: "Saldo invoice yang belum lunas" },
    { label: "Saldo Terlambat", value: summary.overdueBalance, note: `${summary.overdueCount.toLocaleString("id-ID")} invoice terlambat` },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Tagihan" description="Pantau invoice sewa, penerimaan pembayaran, saldo penghuni, dan keterlambatan." />
      <section aria-label="Ringkasan tagihan" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map((item, index) => (
          <Card key={item.label} className={`dashboard-card dashboard-kpi ${["kpi-green", "kpi-blue", "kpi-purple", "kpi-orange"][index]}`}>
            <p className="text-sm font-semibold text-slate-500">{item.label}</p>
            <p className="mt-3 break-words text-2xl font-bold tracking-tight text-slate-900">{item.value}</p>
            <p className="mt-2 text-xs text-slate-400">{item.note}</p>
          </Card>
        ))}
      </section>

      <section className="dashboard-card overflow-hidden rounded-3xl">
        <div className="border-b border-slate-100 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-bold text-slate-900">Daftar Invoice</h2><p className="mt-1 text-sm text-slate-500">Cari dan saring tagihan berdasarkan penghuni, properti, status, atau jatuh tempo.</p></div>
            <Badge tone="neutral">{pagination.total.toLocaleString("id-ID")} invoice</Badge>
          </div>
          <Form method="get" className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <div className="sm:col-span-2 xl:col-span-2">
              <Input name="search" defaultValue={filters.search} placeholder="Cari no. invoice, penghuni, kamar..." aria-label="Cari invoice" />
            </div>
            <select name="status" defaultValue={filters.status} className="h-11 rounded-full border border-slate-200 bg-white px-4 text-sm text-slate-700">
              <option value="all">Semua status</option>
              {Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select name="propertyId" defaultValue={filters.propertyId} className="h-11 rounded-full border border-slate-200 bg-white px-4 text-sm text-slate-700">
              <option value="all">Semua properti</option>
              {properties.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}
            </select>
            <input type="date" name="dateFrom" defaultValue={filters.dateFrom} aria-label="Jatuh tempo dari" className="h-11 rounded-full border border-slate-200 bg-white px-4 text-sm" />
            <input type="date" name="dateTo" defaultValue={filters.dateTo} aria-label="Jatuh tempo sampai" className="h-11 rounded-full border border-slate-200 bg-white px-4 text-sm" />
            <input type="hidden" name="pageSize" value={filters.pageSize} />
            <div className="flex gap-2 sm:col-span-2 xl:col-span-6">
              <Button type="submit" className="px-6">Terapkan Filter</Button>
              <Link to="/tagihan" className="inline-flex h-11 items-center justify-center rounded-full px-4 text-sm font-semibold text-slate-500 hover:bg-slate-100">Reset</Link>
            </div>
          </Form>
          <nav aria-label="Filter cepat status invoice" className="mt-4 flex flex-wrap gap-2">
            {[
              ["all", "Semua"],
              ["unpaid", "Belum dibayar"],
              ["partial", "Sebagian"],
              ["overdue", "Terlambat"],
              ["paid", "Lunas"],
            ].map(([value, label]) => (
              <Link key={value} to={href({ status: value })} className={`rounded-full px-4 py-2 text-xs font-semibold transition ${filters.status === value ? "bg-emerald-700 text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-emerald-200 hover:bg-emerald-50"}`}>{label}</Link>
            ))}
          </nav>
        </div>

        {invoices.length === 0 ? (
          <EmptyState title="Invoice tidak ditemukan" description={pagination.total === 0 ? "Belum ada invoice yang sesuai. Invoice akan muncul setelah Billing Engine menerbitkan tagihan." : "Coba ubah kata kunci atau filter yang digunakan."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1120px] text-sm">
              <thead className="bg-slate-50/90 text-xs uppercase tracking-wider text-slate-500"><tr>
                <th className="px-5 py-4 text-left">Invoice</th><th className="px-5 py-4 text-left">Penghuni / Unit</th><th className="px-5 py-4 text-left">Periode</th><th className="px-5 py-4 text-left">Jatuh Tempo</th><th className="px-5 py-4 text-right">Total</th><th className="px-5 py-4 text-right">Dibayar</th><th className="px-5 py-4 text-right">Sisa</th><th className="px-5 py-4 text-left">Status</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((invoice) => (
                  <tr key={invoice.id} className="transition hover:bg-slate-50/80">
                    <td className="px-5 py-4"><Link to={`/tagihan/${invoice.id}`} className="font-bold text-emerald-700 hover:underline">{invoice.number}</Link><p className="mt-1 text-xs capitalize text-slate-400">{invoice.type}</p></td>
                    <td className="px-5 py-4"><p className="font-semibold text-slate-800">{invoice.tenant}</p><p className="mt-1 text-xs text-slate-500">{invoice.property} · {invoice.room}</p></td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">{invoice.period}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">{invoice.dueDate}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-slate-800">{invoice.total}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-right text-slate-600">{invoice.paid}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-slate-800">{invoice.balance}</td>
                    <td className="px-5 py-4"><Badge tone={STATUS_TONE[invoice.status] ?? "neutral"} dot>{STATUS_LABEL[invoice.status] ?? invoice.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-slate-100 px-5 py-4 sm:px-6">
          <ServerPagination page={pagination.page} pageSize={pagination.pageSize} total={pagination.total} totalPages={pagination.totalPages} itemLabel="invoice" hrefFor={(patch) => href(patch)} />
        </div>
      </section>
    </div>
  );
}
