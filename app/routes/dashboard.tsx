import { Link } from "react-router";
import type { Route } from "./+types/dashboard";
import { Icon } from "../components/icon";
import { requirePermission } from "../lib/auth.server";

export function meta(_: Route.MetaArgs) {
  return [{ title: "Dashboard · Admin Penginapan" }];
}

// Data contoh, ganti dengan hasil query di loader.
const stats = [
  ["Total Reservasi", "24.890", "M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"],
  ["Reservasi Baru", "12.890", "M12 5v14M5 12h14"],
  ["Check-in", "754", "M7 7l10 10M17 8v9H8"],
  ["Check-out", "1.216", "M17 7L7 17M7 8v9h9"],
];
// [hari, % check-in, % check-out]
const week: [string, number, number][] = [
  ["Min", 56, 13], ["Sen", 54, 23], ["Sel", 40, 20], ["Rab", 37, 27],
  ["Kam", 62, 23], ["Jum", 43, 28], ["Sab", 56, 22],
];
const report = [
  ["Total Petugas", "569", "M3 18h18M5 18a7 7 0 0114 0M12 8v3M10 8h4"],
  ["Total Penghuni", "2.342", "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6"],
  ["Total Kamar", "992", "M3 7h18v12H3zM3 12h18M8 4v5M16 4v5"],
  ["Total Transaksi", "76rb", "M3 12a9 9 0 103-6.7L3 8M3 3v5h5M12 7v5l3 2"],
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
      <h1 className="sr-only">Dashboard</h1>
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map(([label, value, d]) => (
          <article key={label} className="raised rounded-4xl p-6">
            <div className="flex items-center gap-4">
              <span className="inset w-14 h-14 shrink-0 rounded-full grid place-items-center">
                <Icon className="w-5 h-5" d={d} />
              </span>
              <p className="text-5xl leading-none">{value}</p>
            </div>
            <p className="mt-7 text-xl text-neutral-600">{label}</p>
          </article>
        ))}
      </section>

      <div className="grid lg:grid-cols-2 gap-3">
        <section className="raised rounded-4xl p-6 flex flex-col">
          <h2 className="sec-title">Statistik Reservasi Mingguan</h2>
          <div className="flex gap-6 mt-3 text-neutral-600">
            <span className="flex items-center gap-2"><i className="w-4 h-4 rounded-full bg-brand" />Check-in</span>
            <span className="flex items-center gap-2"><i className="w-4 h-4 rounded-full bg-mint" />Check-out</span>
          </div>
          <div className="mt-auto pt-10 flex justify-between gap-3">
            {week.map(([day, masuk, keluar]) => (
              <div key={day} className="flex flex-col items-center w-full max-w-16">
                <div className="w-full h-64 flex flex-col gap-0.5">
                  <div className="hatch flex-1 rounded-t-2xl" />
                  <div className="shrink-0 rounded-2xl bg-mint" style={{ height: `${keluar}%` }} />
                  <div className="shrink-0 rounded-2xl bg-sage" style={{ height: `${masuk}%` }} />
                </div>
                <span className="mt-3 text-xs text-neutral-500">{day}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="raised rounded-4xl p-6">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="sec-title">Buat laporan tahunan dengan mudah</h2>
              <p className="text-neutral-500">Ringkasan operasional penginapan Anda.</p>
            </div>
            <Link to="/laporan" aria-label="Buka laporan" className="w-14 h-14 shrink-0 rounded-full bg-black text-white grid place-items-center">
              <Icon className="w-5 h-5" d="M7 17L17 7M8 7h9v9" />
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {report.map(([label, value, d]) => (
              <article key={label} className="rounded-3xl border border-neutral-200 p-6">
                <div className="flex items-center gap-4">
                  <span className="inset w-16 h-16 shrink-0 rounded-full grid place-items-center">
                    <Icon className="w-6 h-6" d={d} />
                  </span>
                  <p className="text-4xl">{value}</p>
                </div>
                <p className="mt-6 text-xl text-neutral-600">{label}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
