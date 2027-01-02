
export interface NavItem {
  to: string;
  label: string;
  icon?: string;
  permission?: string;
  end?: boolean;
  children?: NavItem[];
}

export const navItems: NavItem[] = [
  // Dashboard
  {
    to: "/",
    label: "Dashboard",
    end: true,
    permission: "dashboard.view",
    icon: "M3 11l9-8 9 8M5 10v10h14V10",
  },

  // Operasional
  {
    to: "/properti",
    label: "Properti",
    permission: "properties.view",
    icon: "M3 21h18M5 21V5l7-3 7 3v16M9 21v-6h6v6M9 8h.01M15 8h.01M9 11h.01M15 11h.01",
  },
  {
    to: "/reservasi",
    label: "Reservasi & Sewa",
    permission: "rentals.view",
    icon: "M3 8a3 3 0 013-3h12a3 3 0 013 3v10a3 3 0 01-3 3H6a3 3 0 01-3-3zM8 3v4M16 3v4M3 10h18",
  },
  {
    to: "/kamar",
    label: "Kamar",
    permission: "rooms.view",
    icon: "M3 18v-6a3 3 0 013-3h12a3 3 0 013 3v6M3 18h18M3 21v-3M21 21v-3M6 9V6a2 2 0 012-2h8a2 2 0 012 2v3",
  },
  {
    to: "/tamu",
    label: "Penghuni",
    permission: "residents.view",
    icon: "M9 11.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M17 11a3 3 0 100-6M22 20c0-2.5-1.5-4-4-4.8",
  },

  // Keuangan
  {
    to: "/tagihan",
    label: "Tagihan",
    permission: "invoices.view",
    icon: "M7 3h10l4 4v14H3V3zM17 3v5h4M7 12h10M7 16h10",
  },

   {
      to: "/properti/gedung",
      label: "Gedung",
      permission: "buildings.view",
      icon:"M5 6h14a3 3 0 013 3v7a3 3 0 01-3 3H5a3 3 0 01-3-3V9a3 3 0 013-3zM2 10h20M6 15h4",
    },
    {
      to: "/properti/lantai",
      label: "Lantai",
      permission: "floors.view",
      icon:"M5 6h14a3 3 0 013 3v7a3 3 0 01-3 3H5a3 3 0 01-3-3V9a3 3 0 013-3zM2 10h20M6 15h4",
    },
    {
      to: "/properti/tipe-kamar",
      label: "Tipe Kamar",
      permission: "room_types.view",
      icon:"M5 6h14a3 3 0 013 3v7a3 3 0 01-3 3H5a3 3 0 01-3-3V9a3 3 0 013-3zM2 10h20M6 15h4",
    },

  {
    to: "/pembayaran",
    label: "Pembayaran",
    permission: "payments.view",
    icon: "M5 6h14a3 3 0 013 3v7a3 3 0 01-3 3H5a3 3 0 01-3-3V9a3 3 0 013-3zM2 10h20M6 15h4",
  },
  {
    to: "/deposit-settlement",
    label: "Deposit",
    permission: "deposits.view",
    icon: "M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6",
  },
  {
    to: "/refunds",
    label: "Refund",
    permission: "payments.view",
    icon: "M3 7v5h5M21 17v-5h-5M5.6 9a7 7 0 0111.6-2L21 12M3 12l3.8 5a7 7 0 0011.6-2",
  },

  // Fasilitas dan otomasi
  {
    to: "/utilitas",
    label: "Utilitas",
    permission: "utilities.view",
    icon: "M13 2L4 14h7l-1 8 10-13h-7z",
  },
  {
    to: "/smart-lock",
    label: "Smart Lock",
    permission: "smart_lock.view",
    icon: "M5 11V7a7 7 0 0114 0v4M4 11h16v10H4zM12 15v3",
  },

  // Administrasi
  {
    to: "/laporan",
    label: "Laporan",
    permission: "reports.view",
    icon: "M4 20V10M10 20V4M16 20v-8M22 20H2",
  },
  {
    to: "/pengaturan",
    label: "Pengaturan",
    end: true,
    permission: "settings.manage",
    icon: "M12 15a3 3 0 100-6 3 3 0 000 6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2",
  },
  {
    to: "/pengaturan/organisasi",
    label: "Pengaturan Organisasi",
    permission: "settings.manage",
    icon: "M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6M9 9h.01M15 9h.01",
  },
  {
    to: "/pengaturan/billing",
    label: "Tarif & Billing",
    permission: "billing_settings.manage",
    icon: "M3 3v18h18M7 14l4-4 4 3 5-7M7 18h10",
  },
  {
    to: "/pengaturan/integrasi",
    label: "Pengaturan Integrasi",
    permission: "integrations.manage",
    icon: "M4 7h16M4 12h16M4 17h16M8 4v6M16 14v6",
  },
  {
    to: "/pengaturan/pengguna",
    label: "Pengguna",
    permission: "users.view",
    icon: "M16 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M10 11a4 4 0 100-8 4 4 0 000 8zM20 8v6M23 11h-6",
  },
  {
    to: "/pengaturan/role",
    label: "Role & Permission",
    permission: "roles.view",
    icon: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 00-1.8.1l-.2.1h-3.4l-.1-.2a1.7 1.7 0 00-1.8-.1l-.2.1-1.7-2.9.1-.1a1.7 1.7 0 00.3-1.9l-.1-.2-1.7-2.9.2-.1a1.7 1.7 0 00.9-1.6V8h3.4l.1.2a1.7 1.7 0 001.8.1l.2-.1h3.4v.2a1.7 1.7 0 00.9 1.6l.2.1-1.7 2.9z",
  },
];

export function findNav(pathname: string) {
  return [...navItems]
    .filter((item) =>
      item.end
        ? pathname === item.to
        : pathname === item.to || pathname.startsWith(`${item.to}/`),
    )
    .sort((a, b) => b.to.length - a.to.length)[0];
}
