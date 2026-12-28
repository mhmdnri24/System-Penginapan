import { Form, Link } from "react-router";
import { PageHeader } from "../../../components/page-header";
import { Icon } from "../../../components/icon";
import { Alert, Badge, Button, EmptyState, Input } from "../../../components/ui";
import { ServerPagination } from "../../../components/ui/server-pagination";
import { icons } from "../../../lib/icons";
import type { PropertyListResult } from "../types/property-types";

type Props = {
  result: PropertyListResult;
  filters: { search: string; status: string; sortBy: string; sortDir: string; pageSize: string };
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  busy: boolean;
  message?: { ok?: boolean; message?: string };
};

const pill = "soft inline-flex items-center rounded-full px-4 py-1.5 text-xs font-semibold text-stone-700 hover:bg-bg";
const th = "px-4 py-3 text-left font-medium whitespace-nowrap";
const td = "px-4 py-3 align-middle";

export function PropertyList({ result, filters, canCreate, canUpdate, canDelete, busy, message }: Props) {
  const s = result.statistics;
  const href = (patch: Record<string, string | number>) => {
    const params = new URLSearchParams({ ...filters, page: "1" });
    for (const [key, value] of Object.entries(patch)) params.set(key, String(value));
    return `/properti?${params}`;
  };

  const sortHeader = (key: string, label: string) => {
    const active = filters.sortBy === key;
    const next = active && filters.sortDir === "asc" ? "desc" : "asc";
    return (
      <th className={th} aria-sort={active ? (filters.sortDir === "asc" ? "ascending" : "descending") : undefined}>
        <Link to={href({ sortBy: key, sortDir: next })} preventScrollReset
          className={`inline-flex items-center gap-1 hover:text-brand ${active ? "text-brand" : ""}`}>
          {label}
          {active && (
            <Icon className={`h-3 w-3 ${filters.sortDir === "asc" ? "rotate-180" : ""}`} d={icons.chevronDown} />
          )}
        </Link>
      </th>
    );
  };

  const stats = [
    ["Total properti", s.totalProperties, "M4 21V5l8-2v18M12 8l8 2v11M2 21h20"],
    ["Properti aktif", s.activeProperties, icons.check],
    ["Gedung", s.totalBuildings, "M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M15 10h.01M10 21v-5h4v5"],
    ["Kamar aktif", s.activeRooms, "M3 7v12M3 15h18v4M21 15v-3a3 3 0 00-3-3h-7v6"],
  ] as const;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Properti"
        description="Kelola daftar properti, status operasional, dan pengaturan billing."
        actions={canCreate ? (
          <Link to="/properti/baru" className="btn-primary inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-semibold">
            <Icon d={icons.plus} /> Tambah properti
          </Link>
        ) : undefined}
      />

      {message?.message && <Alert tone={message.ok ? "success" : "danger"} title={message.message} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, value, d]) => (
          <article key={label} className="raised rounded-4xl p-5 md:p-6">
            <div className="flex items-center gap-4">
              <span className="inset grid h-12 w-12 shrink-0 place-items-center rounded-full">
                <Icon className="h-5 w-5" d={d} />
              </span>
              <p className="text-4xl leading-none">{value}</p>
            </div>
            <p className="mt-5 text-neutral-600">{label}</p>
          </article>
        ))}
      </div>

      <section className="raised space-y-4 rounded-4xl p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Filter status" className="inset flex rounded-full p-1">
            {[["all", "Semua"], ["active", "Aktif"], ["inactive", "Nonaktif"]].map(([value, label]) => (
              <Link key={value} to={href({ status: value })}
                className={filters.status === value ? "nav-link nav-link-active" : "nav-link"}>
                {label}
              </Link>
            ))}
          </nav>

          <Form key={JSON.stringify(filters)} method="get" className="flex flex-wrap items-center gap-2">
            {(["status", "sortBy", "sortDir", "pageSize"] as const).map((name) => (
              <input key={name} type="hidden" name={name} value={filters[name]} />
            ))}
            <Input name="search" aria-label="Cari properti" icon={icons.search}
              defaultValue={filters.search} placeholder="Kode, nama, atau kota" className="w-full sm:w-72" />
            <Button type="submit" className="h-11" disabled={busy}>Cari</Button>
            <Link to="/properti" className={pill}>Reset</Link>
          </Form>
        </div>

        <div aria-busy={busy}
          className={`overflow-x-auto rounded-3xl border border-neutral-200 transition-opacity ${busy ? "opacity-50" : ""}`}>
          <table className="w-full min-w-200 text-sm">
            <thead className="bg-bg text-xs text-stone-500">
              <tr>
                {sortHeader("name", "Properti")}
                {sortHeader("code", "Kode")}
                {sortHeader("city", "Lokasi")}
                <th className={th}>Gedung</th>
                {sortHeader("status", "Status")}
                {sortHeader("createdAt", "Dibuat")}
                <th className={`${th} text-right`}>Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {result.items.map((p) => (
                <tr key={p.id} className="hover:bg-bg/60">
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-mint font-semibold text-brand">
                        {p.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <Link to={`/properties/${p.id}`} className="font-semibold hover:text-brand">{p.name}</Link>
                        {p.address && <p className="max-w-60 truncate text-xs text-stone-500">{p.address}</p>}
                      </div>
                    </div>
                  </td>
                  <td className={`${td} whitespace-nowrap text-stone-600`}>{p.code}</td>
                  <td className={td}>
                    <p>{p.city || "-"}</p>
                    <p className="text-xs text-stone-500">{p.province}</p>
                  </td>
                  <td className={td}>{p.buildingCount}</td>
                  <td className={td}>
                    <Badge tone={p.status === "active" ? "mint" : "neutral"} dot>
                      {p.status === "active" ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </td>
                  <td className={`${td} whitespace-nowrap text-xs text-stone-500`}>
                    {new Date(p.createdAt).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" })}
                  </td>
                  <td className={td}>
                    <div className="flex justify-end gap-2">
                      <Link to={`/properties/${p.id}`} className={pill}>Detail</Link>
                      {canUpdate && <Link to={`/properties/${p.id}/edit`} className={pill}>Edit</Link>}
                      {canDelete && (
                        <Form method="post">
                          <input type="hidden" name="intent" value="toggle-status" />
                          <input type="hidden" name="propertyId" value={p.id} />
                          <input type="hidden" name="nextStatus" value={p.status === "active" ? "inactive" : "active"} />
                          <button type="submit" disabled={busy}
                            className={`${pill} ${p.status === "active" ? "text-red-600!" : ""}`}>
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
            <EmptyState title="Properti tidak ditemukan" description="Ubah kata kunci atau filter status." />
          )}
        </div>

        <ServerPagination
          page={result.page}
          pageSize={result.pageSize}
          total={result.total}
          totalPages={result.totalPages}
          itemLabel="properti"
          hrefFor={href}
        />
      </section>
    </div>
  );
}