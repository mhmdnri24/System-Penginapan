import { Link, useLocation } from "react-router";
import { findNav } from "../../lib/nav";
import { Icon } from "../icon";

export function Breadcrumb() {
  const { pathname } = useLocation();
  const current = findNav(pathname);

  return (
    <div className="soft rounded-xl px-3 py-1.5 text-xs inline-flex items-center gap-2">
      <Link to="/" aria-label="Beranda" className="text-brand">
        <Icon className="w-3.5 h-3.5" d="M3 11l9-8 9 8M5 10v10h14V10" />
      </Link>
      <span className="text-stone-400">/</span>
      <span>Admin</span>
      <span className="text-stone-400">/</span>
      <span className="text-brand font-semibold">{current?.label ?? "Halaman"}</span>
    </div>
  );
}
