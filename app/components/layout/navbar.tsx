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
  const profileRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const visibleItems = navItems.filter(
    (item) => !item.permission || auth.permissions.includes(item.permission),
  );
  const mainItems = visibleItems.slice(0, 6);
  const otherItems = visibleItems.slice(6);
  const [othersOpen, setOthersOpen] = useState(false);
  const roleLabel =
    auth.roles.map((role) => role.name).join(", ") || "Tanpa role";

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
    setOthersOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      )
        setProfileOpen(false);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-bg px-3 md:px-6 py-3">
      <nav className="max-w-360 mx-auto flex items-center gap-3">
        <Link to="/" aria-label="Beranda" className="w-11 h-11 shrink-0 rounded-full bg-brand grid place-items-center text-white text-2xl font-semibold italic">
          P
        </Link>
        <ul className="hidden xl:flex items-center gap-0.5 rounded-full bg-white p-1">
          {mainItems.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={item.end} className={linkClass}>
                {item.icon && <Icon d={item.icon} />}
                {item.label}
              </NavLink>
            </li>
          ))}
          {otherItems.length > 0 && (
            <li className="relative">
              <button type="button" className="nav-link" aria-expanded={othersOpen} onClick={() => setOthersOpen((v) => !v)}>
                Lainnya
                <Icon className="w-3 h-3" d="M6 9l6 6 6-6" />
              </button>
              {othersOpen && (
                <div className="absolute right-0 mt-3 w-60 raised neu-raised rounded-3xl p-2">
                  {otherItems.map((item) => (
                    <NavLink key={item.to} to={item.to} end={item.end} className={linkClass}>
                      {item.icon && <Icon d={item.icon} />}
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              )}
            </li>
          )}
        </ul>
        <div className="flex-1" />
        <div className="hidden md:flex">
          {[
            ["Cari", "M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4"],
            ["Notifikasi", "M18 9a6 6 0 10-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"],
          ].map(([label, d]) => (
            <button key={label} type="button" aria-label={label} className="soft w-12 h-12 rounded-full grid place-items-center">
              <Icon className="w-5 h-5" d={d} />
            </button>
          ))}
        </div>
        <div className="relative shrink-0" ref={profileRef}>
          <button
            type="button"
            onClick={() => setProfileOpen((value) => !value)}
            aria-expanded={profileOpen}
            className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-full bg-white"
          >
            <span className="w-8 h-8 rounded-full grid place-items-center bg-mint font-semibold">
              {auth.user.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="hidden md:block text-left leading-tight">
              <b className="text-sm block max-w-36 truncate">
                {auth.user.name}
              </b>
              <span className="text-[10px] text-stone-500">{roleLabel}</span>
            </span>
            <Icon
              className="w-3 h-3 text-stone-500"
              strokeWidth={2.5}
              d="M6 9l6 6 6-6"
            />
          </button>
          {profileOpen && (
            <div className="absolute right-0 mt-3 w-64 raised neu-raised rounded-3xl p-3 text-sm">
              <div className="px-2 py-2 border-b border-stone-200 mb-2">
                <p className="font-semibold text-stone-800">{auth.user.name}</p>
                <p className="text-xs text-stone-500">{auth.user.email}</p>
                <p className="text-xs text-brand mt-1">
                  {auth.organization.name}
                </p>
              </div>
              <Form method="post" action="/logout">
                <Button
                  type="submit"
                  variant="danger"
                  className="w-full"
                  size="sm"
                >
                  <Icon d="M10 17l5-5-5-5M15 12H3M21 4v16" />
                  Logout
                </Button>
              </Form>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((value) => !value)}
          aria-label="Menu"
          aria-expanded={mobileOpen}
          className="xl:hidden w-10 h-10 rounded-full soft grid place-items-center text-brand shrink-0"
        >
          <Icon
            className="w-5 h-5"
            d={mobileOpen ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"}
          />
        </button>
      </nav>
      {mobileOpen && (
        <div className="xl:hidden max-w-360 mx-auto mt-3 raised neu-raised rounded-3xl p-3 grid grid-cols-2 gap-2">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={linkClass}
            >
              {item.icon && <Icon d={item.icon} />}
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </header>
  );
}
