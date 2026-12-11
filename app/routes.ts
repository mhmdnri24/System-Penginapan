import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  layout("routes/admin-layout.tsx", [
    index("routes/dashboard.tsx"),
    route("reservasi", "routes/placeholder.tsx", { id: "reservasi" }),
    route("kamar", "routes/placeholder.tsx", { id: "kamar" }),
    route("tamu", "routes/placeholder.tsx", { id: "tamu" }),
    route("pembayaran", "routes/placeholder.tsx", { id: "pembayaran" }),
    route("laporan", "routes/placeholder.tsx", { id: "laporan" }),
    route("pengaturan", "routes/placeholder.tsx", { id: "pengaturan" }),
    route("komponen", "routes/komponen.tsx"),
  ]),
] satisfies RouteConfig;
