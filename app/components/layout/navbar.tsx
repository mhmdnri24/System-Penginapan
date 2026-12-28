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
  const roleLabel =
    auth.roles.map((role) => role.name).join(", ") || "Tanpa role";

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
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
    <header className="sticky top-0 z-40 px-3 md:px-6 pt-3">
      <nav className="raised rounded-3xl max-w-350 mx-auto px-4 py-2.5 flex items-center gap-4">
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <div className="flex">
            <div className="w-6 h-6 rotate-45 rounded-md bg-sage" />
            <div className="w-6 h-6 rotate-45 rounded-md bg-brand -ml-3 mt-1.5" />
          </div>
          <span className="font-bold text-brand text-lg leading-none ml-1">
            Penginapan
            <span className="block text-[10px] font-medium text-stone-500 tracking-wider">
              ADMIN PANEL
            </span>
          </span>
        </Link>
        <span className="hidden lg:block w-px h-8 bg-stone-300" />
        <ul className="hidden lg:flex items-center gap-1 flex-1 overflow-x-auto hide-scroll">
          {visibleItems.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={item.end} className={linkClass}>
                <Icon d={item.icon} />
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
        <div className="flex-1 lg:hidden" />
        <div className="relative shrink-0" ref={profileRef}>
          <button
            type="button"
            onClick={() => setProfileOpen((value) => !value)}
            aria-expanded={profileOpen}
            className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-full soft"
          >
            <span className="w-8 h-8 rounded-full grid place-items-center bg-linear-to-br from-amber-200 to-rose-300 ring-2 ring-sage">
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
            <div className="absolute right-0 mt-3 w-64 raised rounded-2xl p-3 text-sm">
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
          className="lg:hidden w-10 h-10 rounded-full soft grid place-items-center text-brand shrink-0"
        >
          <Icon
            className="w-5 h-5"
            d={mobileOpen ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"}
          />
        </button>
      </nav>
      {mobileOpen && (
        <div className="lg:hidden max-w-350 mx-auto mt-3 raised rounded-3xl p-3 grid grid-cols-2 gap-2">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={linkClass}
            >
              <Icon d={item.icon} />
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </header>
  );
}
