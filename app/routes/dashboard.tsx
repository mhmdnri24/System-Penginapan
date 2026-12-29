import { Link } from "react-router";
import type { Route } from "./+types/dashboard";
import { Icon } from "../components/icon";
import { requirePermission } from "../lib/auth.server";

export function meta(_: Route.MetaArgs) {
  return [{ title: "Dashboard · Admin Penginapan" }];
}

// Data demo yang sudah ada dipertahankan. Ganti dengan agregasi database saat data dashboard tersedia.
const stats = [
  { label: "Total Reservasi", value: "24.890", icon: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9", color: "kpi-green", trend: "+12%" },
  { label: "Reservasi Baru", value: "12.890", icon: "M12 5v14M5 12h14", color: "kpi-blue", trend: "+8%" },
  { label: "Check-in", value: "754", icon: "M7 7l10 10M17 8v9H8", color: "kpi-orange", trend: "+5%" },
  { label: "Check-out", value: "1.216", icon: "M17 7L7 17M7 8v9h9", color: "kpi-purple", trend: "+6%" },
];

// [hari, persentase check-in, persentase check-out]
const week: [string, number, number][] = [
  ["Min", 56, 13], ["Sen", 54, 23], ["Sel", 40, 20], ["Rab", 37, 27],
  ["Kam", 62, 23], ["Jum", 43, 28], ["Sab", 56, 22],
];

const report = [
  { label: "Total Petugas", value: "569", icon: "M3 18h18M5 18a7 7 0 0114 0M12 8v3M10 8h4", color: "report-teal" },
  { label: "Total Penghuni", value: "2.342", icon: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6", color: "report-sky" },
  { label: "Total Kamar", value: "992", icon: "M3 7h18v12H3zM3 12h18M8 4v5M16 4v5", color: "report-violet" },
  { label: "Total Transaksi", value: "76rb", icon: "M3 12a9 9 0 103-6.7L3 8M3 3v5h5M12 7v5l3 2", color: "report-amber" },
];

export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requirePermission(request, "dashboard.view");
  // Query dashboard berikutnya harus difilter dengan auth.organization.id (tenant aktif).
  return { auth };
}

export default function Dashboard() {
  return (
    <div className="space-y-5">
      <h1 className="sr-only">Dashboard</h1>

      <section aria-label="Ringkasan reservasi" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item) => (
          <article key={item.label} className={`dashboard-card dashboard-kpi ${item.color}`}>
            <div className="relative z-10 flex items-center gap-5">
              <span className="kpi-icon">
                <Icon className="h-7 w-7" d={item.icon} />
              </span>
              <div className="min-w-0">
                <p className="text-3xl font-bold tracking-tight text-slate-900 sm:text-[2.65rem]">{item.value}</p>
                <p className="mt-1 text-sm font-semibold text-slate-600">{item.label}</p>
              </div>
            </div>
            <span className="absolute bottom-4 right-5 z-10 rounded-full bg-white/75 px-3 py-1 text-xs font-bold text-emerald-700">
              <span className="mr-1">↑</span>{item.trend}
            </span>
          </article>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.08fr_1fr]">
        <section className="dashboard-card flex min-h-[430px] flex-col p-5 sm:p-6" aria-labelledby="weekly-title">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/20">
                <Icon className="h-5 w-5" d="M4 19V9M10 19V5M16 19v-7M22 19H2" />
              </span>
              <div>
                <h2 id="weekly-title" className="sec-title">Statistik Reservasi Mingguan</h2>
                <p className="mt-1 text-sm text-slate-500">Aktivitas check-in dan check-out</p>
              </div>
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-600">7 Hari terakhir⌄</span>
          </div>

          <div className="mt-5 flex gap-5 text-sm font-medium text-slate-600">
            <span className="flex items-center gap-2"><i className="h-3 w-3 rounded-full bg-emerald-500" />Check-in</span>
            <span className="flex items-center gap-2"><i className="h-3 w-3 rounded-full bg-teal-100" />Check-out</span>
          </div>

          <div className="mt-auto pt-8">
            <div className="relative flex h-[245px] items-end justify-between gap-2 border-b border-slate-100 px-1 sm:gap-4">
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between pb-1">
                {[0, 1, 2, 3].map((line) => <div key={line} className="border-t border-slate-100" />)}
              </div>
              {week.map(([day, masuk, keluar]) => (
                <div key={day} className="relative z-10 flex h-full w-full max-w-[68px] flex-col items-center justify-end">
                  <div className="mb-2 text-[11px] font-bold text-slate-500">{(masuk * 20).toLocaleString("id-ID")}</div>
                  <div className="flex h-[205px] w-full flex-col justify-end gap-1">
                    <div className="hatch min-h-5 flex-1 rounded-t-xl opacity-70" />
                    <div className="w-full shrink-0 rounded-xl bg-teal-100" style={{ height: `${keluar}%` }} />
                    <div className="w-full shrink-0 rounded-xl bg-gradient-to-t from-emerald-500 to-emerald-400" style={{ height: `${masuk}%` }} />
                  </div>
                  <span className="mt-3 text-xs font-semibold text-slate-500">{day}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="dashboard-card p-5 sm:p-6" aria-labelledby="report-title">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-400 text-white shadow-lg shadow-amber-400/25">
                <Icon className="h-5 w-5" d="M6 3h9l5 5v13H6zM14 3v6h6M9 14h8M9 18h8" />
              </span>
              <div>
                <h2 id="report-title" className="sec-title">Ringkasan Operasional</h2>
                <p className="mt-1 text-sm text-slate-500">Statistik pengelolaan penginapan Anda.</p>
              </div>
            </div>
            <Link to="/laporan" aria-label="Buka laporan" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-emerald-950 text-white transition hover:bg-emerald-700">
              <Icon className="h-5 w-5" d="M7 17L17 7M8 7h9v9" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {report.map((item) => (
              <article key={item.label} className={`report-tile ${item.color}`}>
                <div className="relative z-10 flex items-center gap-4">
                  <span className="report-icon">
                    <Icon className="h-7 w-7" d={item.icon} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-3xl font-bold tracking-tight text-slate-900">{item.value}</p>
                    <p className="mt-1 text-sm font-semibold text-slate-600">{item.label}</p>
                  </div>
                </div>
                <span className="absolute bottom-3 right-4 z-10 grid h-7 w-7 place-items-center rounded-full border-2 border-current/15 text-[var(--tile-color)]">
                  <Icon className="h-4 w-4" d="M5 12h14M13 6l6 6-6 6" />
                </span>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
