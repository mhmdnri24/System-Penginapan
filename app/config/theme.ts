// Ganti warna aksen/primary aplikasi di sini.
export const accentPresets = {
  biru: "#1E9BFF",
  oranye: "#FD8F4A",
  hijau: "#12A871",
  ungu: "#7C5CFF",
  merah: "#F4516C",
} as const;

// Pilih preset, atau isi hex sendiri: export const accent: string = "#0EA5E9";
// test
export const accent: string = accentPresets.hijau;
