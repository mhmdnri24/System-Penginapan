import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { navItems } from "../../lib/nav";
import { Icon } from "../icon";

import { Form } from "react-router";
import { LogOut } from "lucide-react";
import { Button } from "../ui/button";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? "nav-link nav-link-active" : "nav-link";

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  // Tutup menu saat pindah halaman
  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  // Tutup dropdown profil saat klik di luar
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (
        profileRef.current &&
        !profileRef.current.contains(e.target as Node)
      ) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return (
    <header className="sticky top-0 z-40 px-3 md:px-6 pt-3">
      <nav className="raised rounded-3xl max-w-350 mx-auto px-4 py-2.5 flex items-center gap-4">
        {/* Logo */}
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

        {/* Menu horizontal (desktop) */}
        <ul className="hidden lg:flex items-center gap-1 flex-1 overflow-x-auto hide-scroll">
          {navItems.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={item.end} className={linkClass}>
                <Icon d={item.icon} />
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>

        <div className="flex-1 lg:hidden" />

        {/* Search */}
        <label className="hidden xl:flex items-center gap-2 px-3 py-2 rounded-full inset text-sm text-stone-500 w-56">
          <Icon d="M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4" />
          <input
            className="bg-transparent outline-hidden w-full"
            placeholder="Cari tamu / kamar..."
          />
        </label>

        {/* Notifikasi */}
        <button
          type="button"
          aria-label="Notifikasi"
          className="relative w-10 h-10 rounded-full soft grid place-items-center text-brand shrink-0"
        >
          <Icon
            className="w-5 h-5"
            strokeWidth={1.8}
            d="M6 17V11a6 6 0 1112 0v6l2 2H4zM10 21h4"
          />
          <span className="absolute top-1 right-1 w-3 h-3 rounded-full bg-peach border-2 border-surf" />
        </button>

        {/* Profil */}
        <div className="relative shrink-0" ref={profileRef}>
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            aria-expanded={profileOpen}
            className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-full soft"
          >
            <span className="w-8 h-8 rounded-full grid place-items-center bg-linear-to-br from-amber-200 to-rose-300 ring-2 ring-sage">
              👤
            </span>
            <span className="hidden md:block text-left leading-tight">
              <b className="text-sm block">Admin</b>
              <span className="text-[10px] text-stone-500">Resepsionis</span>
            </span>
            <Icon
              className="w-3 h-3 text-stone-500"
              strokeWidth={2.5}
              d="M6 9l6 6 6-6"
            />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-3 w-48 raised rounded-2xl p-2 text-sm">
              <button
                type="button"
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-stone-200/50"
              >
                Profil Saya
              </button>
              <button
                type="button"
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-stone-200/50"
              >
                Ganti Password
              </button>
              <hr className="my-1 border-stone-200" />
              <Form method="post" action="/logout">
                <Button
                  type="submit"
                  variant="ghost"
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-stone-200/50"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Logout
                </Button>
              </Form>
            </div>
          )}
        </div>

        {/* Hamburger */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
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

      {/* Menu mobile */}
      {mobileOpen && (
        <div className="lg:hidden max-w-350 mx-auto mt-3 raised rounded-3xl p-3 grid grid-cols-2 gap-2">
          {navItems.map((item) => (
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
