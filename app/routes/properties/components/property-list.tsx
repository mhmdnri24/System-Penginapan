import { Form, Link } from "react-router";
import { Icon } from "../../../components/icon";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
} from "../../../components/ui";
import { ServerPagination } from "../../../components/ui/server-pagination";
import { icons } from "../../../lib/icons";
import type { PropertyListResult } from "../types/property-types";

type Props = {
  result: PropertyListResult;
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

const th =
  "px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap";
const td = "px-5 py-4 align-middle";
const actionLink =
  "inline-flex items-center justify-center rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 shadow-sm transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700";

const statStyles = [
  {
    color: "green",
    icon: "M4 21V5l8-2v18M12 8l8 2v11M2 21h20",
    tint: "bg-emerald-100 text-emerald-700",
    glow: "bg-emerald-100",
  },
  {
    color: "blue",
    icon: icons.check,
    tint: "bg-blue-100 text-blue-700",
    glow: "bg-blue-100",
  },
  {
    color: "orange",
    icon: "M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M15 10h.01M10 21v-5h4v5",
    tint: "bg-amber-100 text-amber-700",
    glow: "bg-amber-100",
  },
  {
    color: "purple",
    icon: "M3 7v12M3 15h18v4M21 15v-3a3 3 0 00-3-3h-7v6",
    tint: "bg-violet-100 text-violet-700",
    glow: "bg-violet-100",
  },
] as const;

export function PropertyList({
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
    for (const [key, value] of Object.entries(patch))
      params.set(key, String(value));
    return `/properti?${params}`;
  };

  const sortHeader = (key: string, label: string) => {
    const active = filters.sortBy === key;
    const next = active && filters.sortDir === "asc" ? "desc" : "asc";
    return (
      <th
        className={th}
        aria-sort={
          active
            ? filters.sortDir === "asc"
              ? "ascending"
              : "descending"
            : undefined
        }
      >
        <Link
          to={href({ sortBy: key, sortDir: next })}
          preventScrollReset
          className={`inline-flex items-center gap-1.5 transition hover:text-emerald-700 ${active ? "text-emerald-700" : ""}`}
        >
          {label}
          {active && (
            <Icon
              className={`h-3.5 w-3.5 ${filters.sortDir === "asc" ? "rotate-180" : ""}`}
              d={icons.chevronDown}
            />
          )}
        </Link>
      </th>
    );
  };

  const stats = [
    {
      label: "Total Properti",
      value: s.totalProperties,
      style: statStyles[0],
      note: "Seluruh properti terdaftar",
    },
    {
      label: "Properti Aktif",
      value: s.activeProperties,
      style: statStyles[1],
      note: "Siap beroperasi",
    },
    {
      label: "Total Gedung",
      value: s.totalBuildings,
      style: statStyles[2],
      note: "Gedung terdaftar",
    },
    {
      label: "Kamar Aktif",
      value: s.activeRooms,
      style: statStyles[3],
      note: "Unit kamar tersedia",
    },
  ];

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-400">
            <Link
              to="/"
              className="transition hover:text-emerald-600"
              aria-label="Dashboard"
            >
              Dashboard
            </Link>
            <Icon className="h-3 w-3" d={icons.chevronDown} />
            <span className="text-emerald-700">Properti</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Properti
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500">
            Kelola daftar properti, pantau status operasional, dan atur
            informasi penginapan Anda.
          </p>
        </div>
        {canCreate && (
          <Link
            to="/properti/baru"
            className="btn-primary inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold shadow-lg shadow-emerald-500/20 transition hover:-translate-y-0.5"
          >
            <Icon className="h-4 w-4" d={icons.plus} /> Tambah properti
          </Link>
        )}
      </header>

      {message?.message && (
        <Alert
          tone={message.ok ? "success" : "danger"}
          title={message.message}
        />
      )}

      <section
        aria-label="Ringkasan properti"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {stats.map((item) => (
          <article
            key={item.label}
            className={`dashboard-card dashboard-kpi kpi-${item.style.color} min-h-36`}
          >
            <div className="relative z-10 flex items-center gap-4">
              <span
                className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl shadow-sm ${item.style.tint}`}
              >
                <Icon className="h-6 w-6" d={item.style.icon} />
              </span>
              <div className="min-w-0">
                <p className="text-3xl font-bold tracking-tight text-slate-900">
                  {item.value.toLocaleString("id-ID")}
                </p>
                <p className="mt-1 text-sm font-bold text-slate-600">
                  {item.label}
                </p>
              </div>
            </div>
            <p className="relative z-10 mt-4 text-xs font-medium text-slate-400">
              {item.note}
            </p>
          </article>
        ))}
      </section>

      <section
        className="dashboard-card overflow-hidden"
        aria-label="Daftar properti"
      >
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              Daftar Properti
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Lihat dan kelola semua properti yang terdaftar.
            </p>
          </div>
          <Form
            key={JSON.stringify(filters)}
            method="get"
            className="flex w-full flex-col gap-2 sm:flex-row xl:w-auto"
          >
            {(["status", "sortBy", "sortDir", "pageSize"] as const).map(
              (name) => (
                <input
                  key={name}
                  type="hidden"
                  name={name}
                  value={filters[name]}
                />
              ),
            )}
            <Input
              name="search"
              aria-label="Cari properti"
              icon={icons.search}
              defaultValue={filters.search}
              placeholder="Cari nama, kode, atau kota..."
              className="w-full sm:min-w-64"
            />
            <Button type="submit" className="h-11 px-5" disabled={busy}>
              Cari
            </Button>
            <Link
              to="/properti"
              className="inline-flex h-11 items-center justify-center rounded-full px-4 text-sm font-bold text-slate-500 transition hover:bg-slate-100"
            >
              Reset
            </Link>
          </Form>
        </div>

        <div className="flex flex-col gap-3 px-5 pt-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <nav
            aria-label="Filter status"
            className="inset flex flex-wrap rounded-full p-1"
          >
            {[
              ["all", "Semua"],
              ["active", "Aktif"],
              ["inactive", "Nonaktif"],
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
          <p className="text-xs font-medium text-slate-400">
            Menampilkan{" "}
            <span className="font-bold text-slate-600">
              {result.items.length}
            </span>{" "}
            dari{" "}
            <span className="font-bold text-slate-600">{result.total}</span>{" "}
            properti
          </p>
        </div>

        <div
          aria-busy={busy}
          className={`m-5 mt-4 overflow-x-auto rounded-2xl border border-slate-100 transition-opacity sm:m-6 sm:mt-4 ${busy ? "opacity-50" : ""}`}
        >
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-slate-50/90">
              <tr>
                {sortHeader("name", "Properti")}
                {sortHeader("code", "Kode")}
                {sortHeader("city", "Lokasi")}
                <th className={th}>Gedung</th>
                {sortHeader("status", "Status")}
                {sortHeader("createdAt", "Tanggal dibuat")}
                <th className={`${th} text-right`}>Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {result.items.map((p) => (
                <tr key={p.id} className="transition hover:bg-slate-50/80">
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-100 to-teal-50 text-base font-extrabold text-emerald-700 ring-1 ring-emerald-100">
                        {p.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <Link
                          to={`/properties/${p.id}`}
                          className="font-bold text-slate-800 transition hover:text-emerald-700"
                        >
                          {p.name}
                        </Link>
                        {p.address && (
                          <p className="mt-0.5 max-w-64 truncate text-xs text-slate-400">
                            {p.address}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-600">
                      {p.code}
                    </span>
                  </td>
                  <td className={td}>
                    <p className="font-semibold text-slate-700">
                      {p.city || "-"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {p.province}
                    </p>
                  </td>
                  <td className={td}>
                    <span className="font-bold text-slate-700">
                      {p.buildingCount}
                    </span>
                    <span className="ml-1 text-xs text-slate-400">gedung</span>
                  </td>
                  <td className={td}>
                    <Badge
                      tone={p.status === "active" ? "mint" : "neutral"}
                      dot
                    >
                      {p.status === "active" ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </td>
                  <td
                    className={`${td} whitespace-nowrap text-xs font-medium text-slate-500`}
                  >
                    {new Date(p.createdAt).toLocaleDateString("id-ID", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      timeZone: "Asia/Jakarta",
                    })}
                  </td>
                  <td className={td}>
                    <div className="flex justify-end gap-2">
                      <Link to={`/properties/${p.id}`} className={actionLink}>
                        Detail
                      </Link>
                      {canUpdate && (
                        <Link
                          to={`/properties/${p.id}/edit`}
                          className={actionLink}
                        >
                          Edit
                        </Link>
                      )}
                      {canDelete && (
                        <Form method="post">
                          <input
                            type="hidden"
                            name="intent"
                            value="toggle-status"
                          />
                          <input type="hidden" name="propertyId" value={p.id} />
                          <input
                            type="hidden"
                            name="nextStatus"
                            value={
                              p.status === "active" ? "inactive" : "active"
                            }
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className={`inline-flex items-center justify-center rounded-full px-3.5 py-2 text-xs font-bold transition disabled:opacity-50 ${p.status === "active" ? "bg-rose-50 text-rose-600 hover:bg-rose-100" : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"}`}
                          >
                            {p.status === "active" ? "Nonaktifkan" : "Aktifkan"}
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
              title="Properti tidak ditemukan"
              description="Coba ubah kata kunci pencarian atau filter status."
            />
          )}
        </div>

        <div className="border-t border-slate-100 px-5 py-4 sm:px-6">
          <ServerPagination
            page={result.page}
            pageSize={result.pageSize}
            total={result.total}
            totalPages={result.totalPages}
            itemLabel="properti"
            hrefFor={href}
          />
        </div>
      </section>
    </div>
  );
}
