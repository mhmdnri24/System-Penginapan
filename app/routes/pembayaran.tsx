import { PageHeader } from "../components/page-header";
import { requirePermission } from "../lib/auth.server";
import { prisma } from "../lib/db.server";
import type { Route } from "./+types/pembayaran";

function money(value: string | number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value));
}

function dateOnly(value: Date | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
  }).format(value);
}

function periodLabel(start: Date | null, endExclusive: Date | null) {
  if (!start || !endExclusive) return "—";
  const inclusiveEnd = new Date(endExclusive);
  inclusiveEnd.setUTCDate(inclusiveEnd.getUTCDate() - 1);
  return `${dateOnly(start)} – ${dateOnly(inclusiveEnd)}`;
}

export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requirePermission(request, "payments.view");
  const invoices = await prisma.invoice.findMany({
    where: { rental: { organizationId: auth.organization.id } },
    include: {
      rental: {
        include: {
          property: { select: { name: true } },
          room: { select: { code: true, name: true } },
          residents: {
            where: { isPrimary: true, status: "active" },
            include: { resident: { select: { fullName: true } } },
          },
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
      status: invoice.status,
    })),
  };
}

const statusLabel: Record<string, string> = {
  draft: "Draft", unpaid: "Belum Dibayar", partial: "Dibayar Sebagian",
  paid: "Lunas", overdue: "Terlambat", cancelled: "Dibatalkan",
};

export default function PaymentsPage({ loaderData }: Route.ComponentProps) {
  const { invoices } = loaderData;
  return (
    <>
      <PageHeader
        title="Tagihan & Pembayaran"
        description="Pantau invoice sewa, saldo pembayaran, dan status jatuh tempo penghuni."
      />
      <section className="raised rounded-3xl overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-stone-200/70">
          <div>
            <h2 className="font-bold">Daftar Invoice</h2>
            <p className="text-xs text-stone-500 mt-1">100 invoice terbaru untuk organisasi aktif.</p>
          </div>
          <span className="text-xs rounded-full px-3 py-1 inset">{invoices.length} invoice</span>
        </div>
        {invoices.length === 0 ? (
          <div className="p-12 text-center text-sm text-stone-500">Belum ada invoice. Invoice akan muncul setelah kontrak sewa diaktifkan dan Billing Engine dijalankan.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-stone-500 bg-stone-50/70">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">Invoice</th>
                  <th className="text-left font-semibold px-5 py-3">Penghuni / Kamar</th>
                  <th className="text-left font-semibold px-5 py-3">Periode</th>
                  <th className="text-left font-semibold px-5 py-3">Jatuh Tempo</th>
                  <th className="text-right font-semibold px-5 py-3">Total</th>
                  <th className="text-right font-semibold px-5 py-3">Dibayar</th>
                  <th className="text-left font-semibold px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id} className="border-t border-stone-200/60 hover:bg-stone-50/60">
                    <td className="px-5 py-4">
                      <p className="font-semibold">{invoice.number}</p>
                      <p className="text-xs text-stone-500 capitalize">{invoice.type}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-medium">{invoice.tenant}</p>
                      <p className="text-xs text-stone-500">{invoice.property} · {invoice.room}</p>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">{invoice.period}</td>
                    <td className="px-5 py-4 whitespace-nowrap">{invoice.dueDate}</td>
                    <td className="px-5 py-4 text-right font-semibold whitespace-nowrap">{invoice.total}</td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">{invoice.paid}</td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${invoice.status === "paid" ? "bg-emerald-100 text-emerald-700" : invoice.status === "overdue" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"}`}>
                        {statusLabel[invoice.status] ?? invoice.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
