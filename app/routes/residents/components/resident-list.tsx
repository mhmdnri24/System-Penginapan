import { Form, Link } from "react-router";
import { PageHeader } from "../../../components/page-header";
import { Icon } from "../../../components/icon";
import { Alert, Badge, Button, EmptyState, Input } from "../../../components/ui";
import { ServerPagination } from "../../../components/ui/server-pagination";
import { icons } from "../../../lib/icons";
import { RESIDENT_STATUS, type ResidentRecord } from "../types/resident-types";

type Props = {
  result: {
    items: ResidentRecord[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    statistics: { total: number; active: number; inactive: number; renting: number };
  };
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

export function ResidentList({ result, filters, canCreate, canUpdate, canDelete, busy, message }: Props) {
  const s = result.statistics;
  const href = (patch: Record<string, string | number>) => {
    const params = new URLSearchParams({ ...filters, page: "1" });
    for (const [key, value] of Object.entries(patch)) params.set(key, String(value));
    return `/penghuni?${params}`;
  };

  const sortHeader = (key: string, label: string) => {
    const active = filters.sortBy === key;
    const next = active && filters.sortDir === "asc" ? "desc" : "asc";
    return (
      <th className={th}>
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

  const people = "M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7M21 19v-1a4 4 0 00-3-3.9";
  const stats = [
    ["Total penghuni", s.total, people],
    ["Penghuni aktif", s.active, icons.check],
    ["Sedang menyewa", s.renting, "M3 7v12M3 15h18v4M21 15v-3a3 3 0 00-3-3h-7v6"],
    ["Nonaktif", s.inactive, icons.close],
  ] as const;

  return (
    <div className="space-y-4">
      <PageHeader
      
        title="Penghuni"
        description="Kelola data penghuni, kontak, dan status."
        actions={canCreate ? (
          <Link to="/penghuni/baru" className="btn-primary inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-semibold">
            <Icon d={icons.plus} /> Tambah penghuni
          </Link>
        ) : undefined}
         
      />

      {message?.message && <Alert tone={message.ok ? "success" : "danger"} title={message.message} />}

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
            <Input name="search" aria-label="Cari penghuni" icon={icons.search}
              defaultValue={filters.search} placeholder="Kode, nama, atau kontak" className="w-full sm:w-72" />
            <Button type="submit" className="h-11" disabled={busy}>Cari</Button>
            <Link to="/penghuni" className={pill}>Reset</Link>
          </Form>
        </div>

        <div aria-busy={busy}
          className={`overflow-x-auto rounded-3xl border border-neutral-200 transition-opacity ${busy ? "opacity-50" : ""}`}>
          <table className="w-full min-w-200 text-sm">
            <thead className="bg-bg text-xs text-stone-500">
              <tr>
                {sortHeader("fullName", "Penghuni")}
                {sortHeader("residentCode", "Kode")}
                <th className={th}>Kontak</th>
                <th className={th}>NIK</th>
                <th className={th}>Kamar</th>
                {sortHeader("status", "Status")}
                <th className={`${th} text-right`}>Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {result.items.map((r) => (
                <tr key={r.id} className="hover:bg-bg/60">
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-mint font-semibold text-brand">
                        {r.fullName.slice(0, 1).toUpperCase()}
                      </span>
                      <Link to={`/penghuni/${r.id}`} className="font-semibold hover:text-brand">{r.fullName}</Link>
                    </div>
                  </td>
                  <td className={`${td} whitespace-nowrap text-stone-600`}>{r.residentCode}</td>
                  <td className={td}>
                    <p>{r.phone ?? "-"}</p>
                    <p className="text-xs text-stone-500">{r.email}</p>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{r.nik ?? "-"}</td>
                  <td className={td}>{r.currentRoom ?? "-"}</td>
                  <td className={td}>
                    <Badge tone={RESIDENT_STATUS[r.status].tone} dot>{RESIDENT_STATUS[r.status].label}</Badge>
                  </td>
                  <td className={td}>
                    <div className="flex justify-end gap-2">
                      <Link to={`/penghuni/${r.id}`} className={pill}>Detail</Link>
                      {canUpdate && <Link to={`/penghuni/${r.id}/edit`} className={pill}>Edit</Link>}
                      {canDelete && (
                        <Form method="post">
                          <input type="hidden" name="residentId" value={r.id} />
                          <input type="hidden" name="nextStatus" value={r.status === "active" ? "inactive" : "active"} />
                          <button type="submit" disabled={busy}
                            className={`${pill} ${r.status === "active" ? "text-red-600!" : ""}`}>
                            {r.status === "active" ? "Nonaktifkan" : "Aktifkan"}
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
            <EmptyState title="Penghuni tidak ditemukan" description="Ubah filter atau tambah penghuni baru." />
          )}
        </div>

        <ServerPagination page={result.page} pageSize={result.pageSize} total={result.total}
          totalPages={result.totalPages} itemLabel="penghuni" hrefFor={href} />
      </section>
    </div>
  );
}