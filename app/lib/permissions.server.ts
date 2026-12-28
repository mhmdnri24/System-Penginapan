/** Global permission catalog. Keep this as the single source of truth for RBAC. */
export const PERMISSION_DEFINITIONS = [
  ["dashboard.view", "dashboard", "Lihat Dashboard"],
  ["properties.view", "properties", "Lihat Properti"],
  ["properties.create", "properties", "Tambah Properti"],
  ["properties.update", "properties", "Ubah Properti"],
  ["properties.delete", "properties", "Hapus Properti"],
  ["rooms.view", "rooms", "Lihat Kamar"],
  ["rooms.create", "rooms", "Tambah Kamar"],
  ["rooms.update", "rooms", "Ubah Kamar"],
  ["rooms.delete", "rooms", "Hapus Kamar"],
  ["residents.view", "residents", "Lihat Penghuni"],
  ["residents.create", "residents", "Tambah Penghuni"],
  ["residents.update", "residents", "Ubah Penghuni"],
  ["residents.delete", "residents", "Hapus Penghuni"],
  ["rentals.view", "rentals", "Lihat Sewa"],
  ["rentals.create", "rentals", "Tambah Sewa"],
  ["rentals.update", "rentals", "Ubah Sewa"],
  ["rentals.terminate", "rentals", "Akhiri Sewa"],
  ["invoices.view", "invoices", "Lihat Tagihan"],
  ["invoices.create", "invoices", "Buat Tagihan"],
  ["billing.settings.view", "billing", "Lihat Pengaturan Billing"],
  ["billing.settings.manage", "billing", "Kelola Pengaturan Billing"],
  ["billing.runs.execute", "billing", "Jalankan Billing Otomatis"],
  ["payments.view", "payments", "Lihat Pembayaran"],
  ["payments.verify", "payments", "Verifikasi Pembayaran"],
  ["payments.create", "payments", "Buat Pembayaran"],
  ["payments.refund", "payments", "Proses Refund"],
  ["smart_lock.view", "smart_lock", "Lihat Smart Lock"],
  ["smart_lock.manage", "smart_lock", "Kelola Smart Lock"],
  ["users.view", "users", "Lihat Pengguna"],
  ["users.manage", "users", "Kelola Pengguna"],
  ["roles.view", "roles", "Lihat Role"],
  ["roles.manage", "roles", "Kelola Role & Permission"],
  ["settings.manage", "settings", "Kelola Pengaturan"],
  // Reports
["reports.view", "reports", "Lihat Laporan"],

// Utilities
["utilities.view", "utilities", "Lihat Utilitas"],
["utilities.manage", "utilities", "Kelola Utilitas"],

// Billing configuration
["billing_settings.view", "billing_settings", "Lihat Pengaturan Billing"],
["billing_settings.manage", "billing_settings", "Kelola Pengaturan Billing"],

// Payment integrations
["integrations.view", "integrations", "Lihat Integrasi"],
["integrations.manage", "integrations", "Kelola Integrasi Pembayaran"],
] as const;
