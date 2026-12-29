import { useEffect, useRef, useState } from "react";
import { Form, Link, NavLink, useLocation } from "react-router";
import { navItems } from "../../lib/nav";
import { Icon } from "../icon";
import { Button } from "../ui/button";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? "nav-link nav-link-active" : "nav-link";

type NavbarAuth = {
  user: { id: string; name: string; email: string; phone: string | null };
  organization: { id: string; name: string };
  roles: Array<{ id: string; code: string; name: string }>;
  permissions: string[];
};
type Props = { auth: NavbarAuth };

export function Navbar({ auth }: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [othersOpen, setOthersOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const othersRef = useRef<HTMLLIElement>(null);
  const { pathname } = useLocation();

  const visibleItems = navItems.filter(
    (item) => !item.permission || auth.permissions.includes(item.permission),
  );
  const mainItems = visibleItems.slice(0, 6);
  const otherItems = visibleItems.slice(6);
  const roleLabel = auth.roles.map((role) => role.name).join(", ") || "Tanpa role";

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
    setOthersOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
      if (othersRef.current && !othersRef.current.contains(target)) setOthersOpen(false);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-white/70 bg-white/75 px-3 py-3 backdrop-blur-xl sm:px-5">
      <nav aria-label="Navigasi utama" className="mx-auto flex max-w-[1540px] items-center gap-3">
        <Link to="/" aria-label="Beranda" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-2xl font-bold italic text-white shadow-lg shadow-emerald-500/20">
          P
        </Link>

        <ul className="hidden items-center gap-0.5 rounded-full border border-slate-100 bg-white/90 p-1 shadow-sm xl:flex">
          {mainItems.map((item) => (
            <li key={`${item.to}-${item.label}`}>
              <NavLink to={item.to} end={item.end} className={linkClass}>
                {item.icon && <Icon className="h-4 w-4" d={item.icon} />}
                {item.label}
              </NavLink>
            </li>
          ))}
          {otherItems.length > 0 && (
            <li className="relative" ref={othersRef}>
              <button type="button" className="nav-link" aria-expanded={othersOpen} onClick={() => setOthersOpen((value) => !value)}>
                Lainnya <Icon className="h-3.5 w-3.5" d="M6 9l6 6 6-6" />
              </button>
              {othersOpen && (
                <div className="absolute right-0 mt-3 max-h-[70vh] w-64 overflow-y-auto rounded-3xl border border-slate-100 bg-white p-2 shadow-xl shadow-slate-900/10">
                  {otherItems.map((item) => (
                    <NavLink key={`${item.to}-${item.label}`} to={item.to} end={item.end} className={linkClass}>
                      {item.icon && <Icon className="h-4 w-4" d={item.icon} />}
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              )}
            </li>
          )}
        </ul>

        <div className="flex-1" />

        <div className="hidden items-center gap-2 sm:flex">
          <button type="button" aria-label="Cari" className="grid h-11 w-11 place-items-center rounded-full border border-slate-100 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50">
            <Icon className="h-5 w-5" d="M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4" />
          </button>
          <button type="button" aria-label="Notifikasi" className="relative grid h-11 w-11 place-items-center rounded-full border border-slate-100 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50">
            <Icon className="h-5 w-5" d="M18 9a6 6 0 10-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
            <i className="absolute right-2.5 top-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
          </button>
        </div>

        <div className="relative shrink-0" ref={profileRef}>
          <button type="button" onClick={() => setProfileOpen((value) => !value)} aria-expanded={profileOpen} className="flex items-center gap-2 rounded-full border border-slate-100 bg-white py-1 pl-1 pr-3 shadow-sm transition hover:shadow-md">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 font-bold text-emerald-800">
              {auth.user.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="hidden max-w-40 text-left leading-tight md:block">
              <b className="block truncate text-xs font-bold text-slate-800">{auth.user.name}</b>
              <span className="mt-0.5 block text-[10px] font-medium text-slate-500">{roleLabel}</span>
            </span>
            <Icon className="h-3.5 w-3.5 text-slate-500" d="M6 9l6 6 6-6" />
          </button>
          {profileOpen && (
            <div className="absolute right-0 mt-3 w-72 rounded-3xl border border-slate-100 bg-white p-3 text-sm shadow-xl shadow-slate-900/10">
              <div className="mb-2 border-b border-slate-100 px-2 py-2">
                <p className="font-bold text-slate-800">{auth.user.name}</p>
                <p className="text-xs text-slate-500">{auth.user.email}</p>
                <p className="mt-1 text-xs font-semibold text-emerald-700">{auth.organization.name}</p>
              </div>
              <Form method="post" action="/logout">
                <Button type="submit" variant="danger" className="w-full" size="sm">
                  <Icon d="M10 17l5-5-5-5M15 12H3M21 4v16" /> Logout
                </Button>
              </Form>
            </div>
          )}
        </div>

        <button type="button" onClick={() => setMobileOpen((value) => !value)} aria-label="Menu" aria-expanded={mobileOpen} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-emerald-700 shadow-sm xl:hidden">
          <Icon className="h-5 w-5" d={mobileOpen ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} />
        </button>
      </nav>

      {mobileOpen && (
        <div className="mx-auto mt-3 grid max-w-[1540px] grid-cols-2 gap-2 rounded-3xl border border-slate-100 bg-white p-3 shadow-xl shadow-slate-900/10 sm:grid-cols-3 xl:hidden">
          {visibleItems.map((item) => (
            <NavLink key={`${item.to}-${item.label}`} to={item.to} end={item.end} className={linkClass}>
              {item.icon && <Icon className="h-4 w-4" d={item.icon} />}
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </header>
  );
}
