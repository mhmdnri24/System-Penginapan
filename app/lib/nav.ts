export type NavItem = {
  to: string;
  label: string;
  icon: string; // path "d" SVG
  end?: boolean;
};

export const navItems: NavItem[] = [
  { to: "/", label: "Dashboard", end: true, icon: "M3 11l9-8 9 8M5 10v10h14V10" },
  { to: "/reservasi", label: "Reservasi", icon: "M3 8a3 3 0 013-3h12a3 3 0 013 3v10a3 3 0 01-3 3H6a3 3 0 01-3-3zM8 3v4M16 3v4M3 10h18" },
  { to: "/kamar", label: "Kamar", icon: "M3 18v-6a3 3 0 013-3h12a3 3 0 013 3v6M3 18h18M3 21v-3M21 21v-3M6 9V6a2 2 0 012-2h8a2 2 0 012 2v3" },
  { to: "/tamu", label: "Tamu", icon: "M9 11.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M17 11a3 3 0 100-6M22 20c0-2.5-1.5-4-4-4.8" },
  { to: "/pembayaran", label: "Pembayaran", icon: "M5 6h14a3 3 0 013 3v7a3 3 0 01-3 3H5a3 3 0 01-3-3V9a3 3 0 013-3zM2 10h20M6 15h4" },
  { to: "/laporan", label: "Laporan", icon: "M4 20V10M10 20V4M16 20v-8M22 20H2" },
  { to: "/pengaturan", label: "Pengaturan", icon: "M12 15a3 3 0 100-6 3 3 0 000 6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" },
  { to: "/komponen", label: "Komponen", icon: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2" },
];

export function findNav(pathname: string) {
  return navItems.find((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to)));
}
