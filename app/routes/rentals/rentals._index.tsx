import { Link, useLoaderData } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Badge, Button, Card, StatCard } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { listRentals } from "./services/rental-service.server";
import { rentalActor } from "./rental-helpers";

export async function loader({ request }: { request: Request }) {
  const auth = await requirePermission(request, "rentals.view");
  const url = new URL(request.url);
  const result = await listRentals(rentalActor(request, auth), url.searchParams.get("q") ?? "", url.searchParams.get("status") ?? "all");
  return result;
}

const money = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const statusLabel: Record<string, string> = { draft: "Draft", active: "Aktif", expired: "Berakhir", terminated: "Dihentikan", cancelled: "Dibatalkan" };

export default function RentalsIndexRoute() {
  const { items, total, statistics } = useLoaderData<typeof loader>();
  return (
    <div className="space-y-6">
      <PageHeader title="Reservasi & Sewa" description="Kelola kontrak sewa, penghuni, periode, dan penerbitan tagihan."
        actions={<Link to="/reservasi/baru"><Button>Tambah Sewa</Button></Link>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total kontrak" value={statistics.total} icon="M8 2h8l4 4v16H4V2zM8 10h8M8 14h8M8 18h5" />
        <StatCard label="Draft" value={statistics.draft} icon="M4 4h16v16H4zM8 9h8M8 13h5" />
        <StatCard label="Sewa aktif" value={statistics.active} icon="M5 12l4 4L19 6" />
        <StatCard label="Berakhir / dihentikan" value={statistics.expired + statistics.terminated} icon="M6 6l12 12M18 6L6 18" />
      </div>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 p-5">
          <div><h2 className="font-semibold">Daftar Sewa</h2><p className="sub mt-1 text-stone-500">{total} kontrak ditemukan · maksimum 100 data terbaru</p></div>
          <form className="flex flex-wrap gap-2" method="get">
            <input name="q" placeholder="Cari kode, penghuni, kamar..." className="soft min-w-56 rounded-full px-4 py-2 text-sm" />
            <select name="status" defaultValue="all" className="soft rounded-full px-4 py-2 text-sm">
              <option value="all">Semua status</option>{Object.entries(statusLabel).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
            </select><Button type="submit" variant="secondary">Filter</Button>
          </form>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500"><tr>
              <th className="px-5 py-3">Kode sewa</th><th className="px-5 py-3">Penghuni</th><th className="px-5 py-3">Properti / Kamar</th><th className="px-5 py-3">Periode</th><th className="px-5 py-3 text-right">Harga / bulan</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Invoice</th>
            </tr></thead>
            <tbody className="divide-y divide-stone-100">
              {items.map((r) => <tr key={r.id} className="hover:bg-stone-50">
                <td className="px-5 py-4"><Link className="font-semibold text-brand hover:underline" to={`/reservasi/${r.id}`}>{r.rentalCode}</Link></td>
                <td className="px-5 py-4"><div className="font-medium">{r.resident?.fullName ?? "Belum ditentukan"}</div><div className="text-xs text-stone-500">{r.resident?.residentCode ?? "—"}</div></td>
                <td className="px-5 py-4"><div>{r.propertyName}</div><div className="text-xs text-stone-500">{r.roomCode} · {r.buildingName}</div></td>
                <td className="px-5 py-4">{r.startDate} – {r.endDate ?? "Tanpa batas"}</td>
                <td className="px-5 py-4 text-right font-medium">{money(r.rentalPrice)}</td>
                <td className="px-5 py-4"><Badge tone={r.status === "active" ? "mint" : r.status === "draft" ? "peach" : "neutral"}>{statusLabel[r.status] ?? r.status}</Badge></td>
                <td className="px-5 py-4">{r.invoiceCount}</td>
              </tr>)}
              {!items.length && <tr><td colSpan={7} className="px-5 py-12 text-center text-stone-500">Belum ada data sewa. Tambahkan kontrak pertama untuk memulai.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
