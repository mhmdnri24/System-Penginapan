import {
  type RouteConfig,
  index,
  layout,
  route,
} from "@react-router/dev/routes";

export default [
  layout("routes/admin-layout.tsx", [
    index("routes/dashboard.tsx"),
    route("reservasi", "routes/rentals/rentals._index.tsx", { id: "reservasi" }),
    route("reservasi/baru", "routes/rentals/rentals.new.tsx", { id: "reservasi-new" }),
    route("reservasi/:rentalId", "routes/rentals/$rental-id.tsx", { id: "reservasi-detail" }),
    route("reservasi/:rentalId/edit", "routes/rentals/$rental-id.edit.tsx", { id: "reservasi-edit" }),

 
     
    route("pembayaran", "routes/pembayaran.tsx"),
    route("refunds", "routes/refunds.tsx", { id: "refunds" }),
    route("deposit-settlement", "routes/deposit-settlement.tsx", { id: "deposit-settlement" }),
    route("laporan", "routes/placeholder.tsx", { id: "laporan" }),
    route("pengaturan", "routes/placeholder.tsx", { id: "pengaturan" }),
    route("pengaturan/organisasi", "routes/organization-settings.tsx", { id: "organization-settings" }),
    route("pengaturan/pengguna", "routes/users/users._index.tsx"),
    route("pengaturan/pengguna/baru", "routes/users/users.new.tsx"),
    route("pengaturan/pengguna/:userId", "routes/users/$user-id.tsx"),
    route("pengaturan/pengguna/:userId/edit", "routes/users/$user-id.edit.tsx"),
    route("pengaturan/role", "routes/roles.tsx"),
    route("komponen", "routes/komponen.tsx"),

    // Property Management Module (kebab-case, scoped inside admin-layout)
    route("properti", "routes/properties/properties._index.tsx", {
      id: "properti-index",
    }),
    route("properti/baru", "routes/properties/properties.new.tsx", {
      id: "properti-new",
    }),
    route("properti/gedung", "routes/property-structure/buildings.tsx", { id: "property-buildings" }),
    route("properti/lantai", "routes/property-structure/floors.tsx", { id: "property-floors" }),
    route("properti/tipe-kamar", "routes/property-structure/room-types.tsx", { id: "property-room-types" }),
    route("properties/:propertyId", "routes/properties/$property-id.tsx", {
      id: "properti-detail",
    }),
    route(
      "properties/:propertyId/edit",
      "routes/properties/$property-id.edit.tsx",
      { id: "properti-edit" },
    ),

    route("tagihan", "routes/invoices.tsx", { id: "tagihan" }),
    route("tagihan/:invoiceId", "routes/invoices.$invoiceId.tsx", { id: "invoice-detail" }),
    route("tagihan/:invoiceId/pembayaran-cash", "routes/cash-payment.tsx", { id: "cash-payment" }),
    route("utilitas", "routes/utilities/utilities._index.tsx", { id: "utilitas" }),
    route("smart-lock", "routes/smart-lock/smart-lock._index.tsx", { id: "smart-lock" }),
    route("pengaturan/billing", "routes/billing-settings.tsx", {
      id: "billing-settings",
    }),
    route("pengaturan/integrasi", "routes/integration-settings.tsx", {
      id: "payment-integrations",
    }),

    route("kamar", "routes/rooms/rooms._index.tsx", { id: "kamar-index" }),
    route("kamar/baru", "routes/rooms/rooms.new.tsx", { id: "kamar-new" }),
    route("kamar/:roomId", "routes/rooms/$room-id.tsx", { id: "kamar-detail" }),
    route("kamar/:roomId/edit", "routes/rooms/$room-id.edit.tsx", {
      id: "kamar-edit",
    }),

    route("tamu", "routes/residents/residents._index.tsx", { id: "penghuni-index" }),
    route("penghuni/baru", "routes/residents/residents.new.tsx", { id: "penghuni-new" }),
    route("penghuni/:residentId", "routes/residents/$resident-id.tsx", { id: "penghuni-detail" }),
    route("penghuni/:residentId/portal-access", "routes/resident-portal-access.tsx", { id: "resident-portal-access" }),
    route("penghuni/:residentId/edit", "routes/residents/$resident-id.edit.tsx", { id: "penghuni-edit" }),

  ]),

  route("portal/login", "routes/portal-login.tsx"),
  route("portal/logout", "routes/portal-logout.ts"),
  route("portal/tagihan/:invoiceId", "routes/portal-invoice.tsx"),
  route("portal/pembayaran/:paymentId/qr", "routes/portal-qr.ts"),
  route("portal/pembayaran/:paymentId", "routes/portal-payment.tsx"),
  route("portal", "routes/portal-dashboard.tsx"),
  route("login", "routes/auth/login.tsx"),
  route("register", "routes/auth/register.tsx"),
  route("logout", "routes/auth/logout.tsx"),
  route("api/webhooks/midtrans", "routes/api.webhooks.midtrans.ts"),
  route("api/webhooks/ttlock", "routes/api.webhooks.ttlock.ts"),
  route("api/invoices/:invoiceId/pay", "routes/api.invoices.$invoiceId.pay.ts"),
] satisfies RouteConfig;
