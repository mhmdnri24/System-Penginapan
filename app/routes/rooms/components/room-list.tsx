
import { Form, Link } from "react-router";
import { PageHeader } from "../../../components/page-header";
import { Icon } from "../../../components/icon";
import { Alert, Badge, Button, EmptyState, Input } from "../../../components/ui";
import { ServerPagination } from "../../../components/ui/server-pagination";
import { icons } from "../../../lib/icons";
import { ROOM_STATUS, type RoomRecord } from "../types/room-types";

type Props = {
  result: {
    items: RoomRecord[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    statistics: {
      total: number;
      active: number;
      maintenance: number;
      inactive: number;
    };
  };
  filters: {
    search: string;
    status: string;
    sortBy: string;
    sortDir: string;
    pageSize: string;
  };
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  busy: boolean;
  message?: { ok?: boolean; message?: string };
};

const pill =
  "inline-flex items-center rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700";

const th = "px-5 py-4 text-left font-semibold whitespace-nowrap";
const td = "px-5 py-4 align-middle";

export const rupiah = (n: number) =>
  `Rp ${n.toLocaleString("id-ID")}`;

export function RoomList({
  result,
  filters,
  canCreate,
  canUpdate,
  canDelete,
  busy,
  message,
}: Props) {
  const s = result.statistics;

  const href = (patch: Record<string, string | number>) => {
    const params = new URLSearchParams({ ...filters, page: "1" });

    for (const [key, value] of Object.entries(patch)) {
      params.set(key, String(value));
    }

    return `/kamar?${params}`;
  };

  const sortHeader = (key: string, label: string) => {
    const active = filters.sortBy === key;
    const next =
      active && filters.sortDir === "asc" ? "desc" : "asc";

    return (
      <th className={`${th} text-xs uppercase tracking-wider text-slate-500`}>
        <Link
          to={href({ sortBy: key, sortDir: next })}
          preventScrollReset
          className={`inline-flex items-center gap-1 hover:text-emerald-600 ${
            active ? "text-emerald-600" : ""
          }`}
        >
          {label}
          {active && (
            <Icon
              className={`h-3 w-3 ${
                filters.sortDir === "asc" ? "rotate-180" : ""
              }`}
              d={icons.chevronDown}
            />
          )}
        </Link>
      </th>
    );
  };

  const bed =
    "M3 7v12M3 15h18v4M21 15v-3a3 3 0 00-3-3h-7v6";

  const stats = [
    {
      label: "Total Kamar",
      value: s.total,
      icon: bed,
      color: "kpi-green",
      description: "Seluruh kamar terdaftar",
    },
    {
      label: "Kamar Aktif",
      value: s.active,
      icon: icons.check,
      color: "kpi-blue",
      description: "Kamar siap digunakan",
    },
    {
      label: "Dalam Perbaikan",
      value: s.maintenance,
      icon: icons.alert,
      color: "kpi-orange",
      description: "Kamar maintenance",
    },
    {
      label: "Kamar Nonaktif",
      value: s.inactive,
      icon: icons.close,
      color: "kpi-purple",
      description: "Kamar tidak beroperasi",
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kamar"
        description="Kelola daftar kamar, harga, dan status operasional."
        actions={
          canCreate ? (
            <Link
              to="/kamar/baru"
              className="btn-primary inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-semibold shadow-lg shadow-emerald-500/15"
            >
              <Icon d={icons.plus} />
              Tambah Kamar
            </Link>
          ) : undefined
        }
      />

      {message?.message && (
        <Alert
          tone={message.ok ? "success" : "danger"}
          title={message.message}
        />
      )}

      {/* KPI - Menggunakan design system dashboard */}
      <section
        aria-label="Statistik kamar"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {stats.map((item) => (
          <article
            key={item.label}
            className={`dashboard-card dashboard-kpi ${item.color}`}
          >
            <div className="relative z-10 flex items-center gap-5">
              <span className="kpi-icon">
                <Icon className="h-7 w-7" d={item.icon} />
              </span>

              <div className="min-w-0">
                <p className="text-3xl font-bold tracking-tight text-slate-900 sm:text-[2.65rem]">
                  {item.value.toLocaleString("id-ID")}
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-600">
                  {item.label}
                </p>
              </div>
            </div>

            <span className="absolute bottom-4 right-5 z-10 rounded-full bg-white/75 px-3 py-1 text-xs font-bold text-slate-600">
              {item.description}
            </span>
          </article>
        ))}
      </section>

      {/* Daftar Kamar */}
      <section
        className="dashboard-card space-y-5 p-5 sm:p-6"
        aria-label="Daftar kamar"
      >
        {/* Header section */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/20">
              <Icon className="h-5 w-5" d={bed} />
            </span>

            <div>
              <h2 className="sec-title">Daftar Kamar</h2>
              <p className="mt-1 text-sm text-slate-500">
                Informasi dan pengelolaan seluruh kamar.
              </p>
            </div>
          </div>

          <span className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-600">
            {result.total.toLocaleString("id-ID")} Kamar
          </span>
        </div>

        {/* Filter and Search */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <nav
            aria-label="Filter status"
            className="inset flex flex-wrap rounded-full p-1"
          >
            {[
              ["all", "Semua"],
              ...Object.entries(ROOM_STATUS).map(([k, v]) => [
                k,
                v.label,
              ]),
            ].map(([value, label]) => (
              <Link
                key={value}
                to={href({ status: value })}
                className={
                  filters.status === value
                    ? "nav-link nav-link-active"
                    : "nav-link"
                }
              >
                {label}
              </Link>
            ))}
          </nav>

          <Form
            key={JSON.stringify(filters)}
            method="get"
            className="flex flex-wrap items-center gap-2"
          >
            {(
              ["status", "sortBy", "sortDir", "pageSize"] as const
            ).map((name) => (
              <input
                key={name}
                type="hidden"
                name={name}
                value={filters[name]}
              />
            ))}

            <Input
              name="search"
              aria-label="Cari kamar"
              icon={icons.search}
              defaultValue={filters.search}
              placeholder="Kode, nama, atau tipe"
              className="w-full sm:w-72"
            />

            <Button
              type="submit"
              className="h-11 rounded-full px-5"
              disabled={busy}
            >
              Cari
            </Button>

            <Link to="/kamar" className={pill}>
              Reset
            </Link>
          </Form>
        </div>

        {/* Table */}
        <div
          aria-busy={busy}
          className={`overflow-x-auto rounded-3xl border border-slate-200 transition-opacity ${
            busy ? "opacity-50" : ""
          }`}
        >
          <table className="w-full min-w-200 text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                {sortHeader("code", "Kamar")}
                <th className={th}>Lokasi</th>
                <th className={th}>Tipe</th>
                {sortHeader("capacity", "Kapasitas")}
                {sortHeader("monthlyPrice", "Harga/bulan")}
                {sortHeader("status", "Status")}
                <th className={`${th} text-right`}>Aksi</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {result.items.map((r) => (
                <tr
                  key={r.id}
                  className="transition-colors hover:bg-emerald-50/40"
                >
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-600">
                        <Icon className="h-5 w-5" d={bed} />
                      </span>

                      <div>
                        <Link
                          to={`/kamar/${r.id}`}
                          className="font-bold text-slate-800 hover:text-emerald-600"
                        >
                          {r.code}
                        </Link>

                        {r.name && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            {r.name}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className={td}>
                    <p className="font-semibold text-slate-700">
                      {r.propertyName}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {r.buildingName} · {r.floorLabel}
                    </p>
                  </td>

                  <td className={td}>
                    <span className="inline-flex rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
                      {r.roomTypeName}
                    </span>
                  </td>

                  <td className={td}>
                    <span className="font-semibold text-slate-700">
                      {r.capacity}
                    </span>
                    <span className="ml-1 text-xs text-slate-500">
                      orang
                    </span>
                  </td>

                  <td className={`${td} whitespace-nowrap`}>
                    <span className="font-bold text-slate-800">
                      {rupiah(r.monthlyPrice)}
                    </span>
                  </td>

                  <td className={td}>
                    <Badge
                      tone={ROOM_STATUS[r.status].tone}
                      dot
                    >
                      {ROOM_STATUS[r.status].label}
                    </Badge>
                  </td>

                  <td className={td}>
                    <div className="flex justify-end gap-2">
                      <Link
                        to={`/kamar/${r.id}`}
                        className={pill}
                      >
                        Detail
                      </Link>

                      {canUpdate && (
                        <Link
                          to={`/kamar/${r.id}/edit`}
                          className={pill}
                        >
                          Edit
                        </Link>
                      )}

                      {canDelete && (
                        <Form method="post">
                          <input
                            type="hidden"
                            name="roomId"
                            value={r.id}
                          />
                          <input
                            type="hidden"
                            name="nextStatus"
                            value={
                              r.status === "active"
                                ? "inactive"
                                : "active"
                            }
                          />

                          <button
                            type="submit"
                            disabled={busy}
                            className={`${pill} ${
                              r.status === "active"
                                ? "border-red-100 bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700"
                                : "border-emerald-100 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            }`}
                          >
                            {r.status === "active"
                              ? "Nonaktifkan"
                              : "Aktifkan"}
                          </button>
                        </Form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {result.items.length === 0 && (
            <EmptyState
              title="Kamar tidak ditemukan"
              description="Ubah filter atau tambah kamar baru."
            />
          )}
        </div>

        {/* Pagination */}
        <div className="border-t border-slate-100 pt-4">
          <ServerPagination
            page={result.page}
            pageSize={result.pageSize}
            total={result.total}
            totalPages={result.totalPages}
            itemLabel="kamar"
            hrefFor={href}
          />
        </div>
      </section>
    </div>
  );
}
