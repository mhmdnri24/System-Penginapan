import type { Route } from "./+types/dashboard";
import { Icon } from "../components/icon";
import { PageHeader } from "../components/page-header";
import { requirePermission } from "../lib/auth.server";

export function meta(_: Route.MetaArgs) {
  return [{ title: "Dashboard · Admin Penginapan" }];
}

const stats = [
  { label: "Check-in Hari Ini", value: "12", note: "+3 dari kemarin", noteClass: "bg-mint text-brand", icon: "M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4M10 17l5-5-5-5M15 12H3" },
  { label: "Check-out Hari Ini", value: "8", note: "3 belum selesai", noteClass: "bg-cream text-amber-700", icon: "M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" },
  { label: "Okupansi", value: "75%", progress: 75, icon: "M4 20V10M10 20V4M16 20v-8M22 20H2" },
  { label: "Pendapatan Hari Ini", value: "Rp 8.450.000", note: "+12% minggu ini", noteClass: "bg-mint text-brand", icon: "M5 6h14a3 3 0 013 3v7a3 3 0 01-3 3H5a3 3 0 01-3-3V9a3 3 0 013-3zM2 10h20" },
];

export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requirePermission(
    request,
    "dashboard.view"
  );

  // Ambil data kamar berdasarkan organization aktif.
  // Gunakan auth.organization.id sebagai filter tenant.

  return {
    auth,
  };
}

export default function Dashboard() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Ringkasan operasional penginapan hari ini."
        actions={
          <>
            <button className="px-6 py-2.5 rounded-xl font-semibold text-brand border-2 border-brand/70 bg-surf text-sm">
              Export Laporan
            </button>
            <button className="btn-primary px-6 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2">
              <Icon strokeWidth={3} d="M12 5v14M5 12h14" />
              Reservasi Baru
            </button>
          </>
        }
      />

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="raised rounded-3xl p-5">
            <div className="flex justify-between items-start">
              <p className="sub text-stone-600">{s.label}</p>
              <span className="w-10 h-10 rounded-xl inset grid place-items-center text-brand shrink-0">
                <Icon className="w-5 h-5" d={s.icon} />
              </span>
            </div>
            <p className="text-2xl lg:text-3xl font-bold mt-2">{s.value}</p>
            {s.progress !== undefined ? (
              <div className="h-2.5 rounded-full inset mt-3">
                <div className="h-full rounded-full bg-brand" style={{ width: `${s.progress}%` }} />
              </div>
            ) : (
              <span className={`inline-block mt-2 px-3 py-0.5 rounded-full text-xs font-semibold ${s.noteClass}`}>
                {s.note}
              </span>
            )}
          </div>
        ))}
      </section>

      <section className="raised rounded-3xl p-6">
        <h2 className="sec-title text-lg">Reservasi Terbaru</h2>
        <p className="text-sm text-stone-500 mt-4">Konten dashboard menyusul di tahap berikutnya.</p>
      </section>
    </>
  );
}
