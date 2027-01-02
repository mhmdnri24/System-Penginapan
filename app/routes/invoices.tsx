import { Link } from "react-router";
import type { Route } from "./+types/invoices";
import { PageHeader } from "../components/page-header";
import { requirePermission } from "../lib/auth.server";
import { prisma } from "../lib/db.server";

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
const statusLabel: Record<string, string> = {
  draft: "Draft", unpaid: "Belum Dibayar", partial: "Dibayar Sebagian",
  paid: "Lunas", overdue: "Terlambat", cancelled: "Dibatalkan",
};
function statusClass(status: string) {
  if (status === "paid") return "bg-emerald-100 text-emerald-700";
  if (status === "overdue") return "bg-rose-100 text-rose-700";
  if (status === "cancelled") return "bg-stone-100 text-stone-600";
  return "bg-amber-100 text-amber-700";
}

export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requirePermission(request, "invoices.view");
  const invoices = await prisma.invoice.findMany({
    where: { rental: { organizationId: auth.organization.id } },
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
    take: 100,
  });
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
      penalty: money(invoice.penaltyAmount.toString()),
      status: invoice.status,
    })),
  };
}

export default function InvoicesPage({ loaderData }: Route.ComponentProps) {
  const { invoices } = loaderData;
  return (
    <div className="space-y-5">
      <PageHeader title="Tagihan" description="Kelola invoice sewa, saldo penghuni, dan denda keterlambatan." />
      <section className="raised overflow-hidden rounded-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/70 p-5">
          <div><h2 className="font-bold">Daftar Invoice</h2><p className="mt-1 text-xs text-stone-500">100 invoice terbaru pada organisasi ini.</p></div>
          <span className="inset rounded-full px-3 py-1 text-xs">{invoices.length} invoice</span>
        </div>
        {invoices.length === 0 ? (
          <div className="p-12 text-center text-sm text-stone-500">Belum ada invoice. Invoice akan muncul setelah kontrak sewa aktif dan Billing Engine dijalankan.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-sm">
              <thead className="bg-stone-50/70 text-xs text-stone-500"><tr>
                <th className="px-5 py-3 text-left">Invoice</th><th className="px-5 py-3 text-left">Penghuni / Kamar</th><th className="px-5 py-3 text-left">Periode</th><th className="px-5 py-3 text-left">Jatuh Tempo</th><th className="px-5 py-3 text-right">Denda</th><th className="px-5 py-3 text-right">Total</th><th className="px-5 py-3 text-right">Dibayar</th><th className="px-5 py-3 text-left">Status</th>
              </tr></thead>
              <tbody>{invoices.map((invoice) => (
                <tr key={invoice.id} className="border-t border-stone-200/60 hover:bg-stone-50/60">
                  <td className="px-5 py-4"><Link to={`/tagihan/${invoice.id}`} className="font-semibold text-emerald-700 hover:underline">{invoice.number}</Link><p className="mt-0.5 text-xs capitalize text-stone-500">{invoice.type}</p></td>
                  <td className="px-5 py-4"><p className="font-medium">{invoice.tenant}</p><p className="text-xs text-stone-500">{invoice.property} · {invoice.room}</p></td>
                  <td className="whitespace-nowrap px-5 py-4">{invoice.period}</td><td className="whitespace-nowrap px-5 py-4">{invoice.dueDate}</td>
                  <td className="whitespace-nowrap px-5 py-4 text-right">{invoice.penalty}</td><td className="whitespace-nowrap px-5 py-4 text-right font-semibold">{invoice.total}</td><td className="whitespace-nowrap px-5 py-4 text-right">{invoice.paid}</td>
                  <td className="px-5 py-4"><span className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${statusClass(invoice.status)}`}>{statusLabel[invoice.status] ?? invoice.status}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
