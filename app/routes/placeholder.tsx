import { useLocation } from "react-router";
import type { Route } from "./+types/placeholder";
import { PageHeader } from "../components/page-header";
import { findNav } from "../lib/nav";
import { requirePermission } from "../lib/auth.server";

const routePermissions: Record<string, string> = {
  "/reservasi": "rentals.view",
  "/kamar": "rooms.view",
  "/tamu": "residents.view",
  "/pembayaran": "payments.view",
  "/laporan": "dashboard.view",
  "/pengaturan": "settings.manage",
};

export async function loader({ request }: Route.LoaderArgs) {
  const pathname = new URL(request.url).pathname;
  const permission = routePermissions[pathname] ?? "dashboard.view";
  await requirePermission(request, permission);
  return null;
}

export default function Placeholder() {
  const { pathname } = useLocation();
  const title = findNav(pathname)?.label ?? "Halaman";
  return <><PageHeader title={title} description={`Halaman ${title} sedang dalam pengembangan.`}/><section className="raised rounded-3xl p-10 text-center"><div className="inset w-16 h-16 rounded-2xl mx-auto grid place-items-center text-2xl">🚧</div><p className="font-bold mt-4">Belum ada konten</p><p className="text-xs text-stone-600 mt-1">Ganti file ini dengan route {title} yang sebenarnya.</p></section></>;
}
