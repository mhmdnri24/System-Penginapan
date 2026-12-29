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
    statistics: { total: number; active: number; maintenance: number; inactive: number };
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
export const rupiah = (n: number) => `Rp ${n.toLocaleString("id-ID")}`;

export function RoomList({ result, filters, canCreate, canUpdate, canDelete, busy, message }: Props) {
  const s = result.statistics;
  const href = (patch: Record<string, string | number>) => {
    const params = new URLSearchParams({ ...filters, page: "1" });
    for (const [key, value] of Object.entries(patch)) params.set(key, String(value));
    return `/kamar?${params}`;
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

  const bed = "M3 7v12M3 15h18v4M21 15v-3a3 3 0 00-3-3h-7v6";
  const stats = [
    ["Total kamar", s.total, bed],
    ["Kamar aktif", s.active, icons.check],
    ["Perbaikan", s.maintenance, icons.alert],
    ["Nonaktif", s.inactive, icons.close],
  ] as const;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Kamar"
        description="Kelola daftar kamar, harga, dan status operasional."
        actions={canCreate ? (
          <Link to="/kamar/baru" className="btn-primary inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-semibold">
            <Icon d={icons.plus} /> Tambah kamar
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
            {[["all", "Semua"], ...Object.entries(ROOM_STATUS).map(([k, v]) => [k, v.label])].map(([value, label]) => (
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
            <Input name="search" aria-label="Cari kamar" icon={icons.search}
              defaultValue={filters.search} placeholder="Kode, nama, atau tipe" className="w-full sm:w-72" />
            <Button type="submit" className="h-11" disabled={busy}>Cari</Button>
            <Link to="/kamar" className={pill}>Reset</Link>
          </Form>
        </div>

        <div aria-busy={busy}
          className={`overflow-x-auto rounded-3xl border border-neutral-200 transition-opacity ${busy ? "opacity-50" : ""}`}>
          <table className="w-full min-w-200 text-sm">
            <thead className="bg-bg text-xs text-stone-500">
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
            <tbody className="divide-y divide-stone-100">
              {result.items.map((r) => (
                <tr key={r.id} className="hover:bg-bg/60">
                  <td className={td}>
                    <Link to={`/kamar/${r.id}`} className="font-semibold hover:text-brand">{r.code}</Link>
                    {r.name && <p className="text-xs text-stone-500">{r.name}</p>}
                  </td>
                  <td className={td}>
                    <p>{r.propertyName}</p>
                    <p className="text-xs text-stone-500">{r.buildingName} · {r.floorLabel}</p>
                  </td>
                  <td className={td}>{r.roomTypeName}</td>
                  <td className={td}>{r.capacity} orang</td>
                  <td className={`${td} whitespace-nowrap`}>{rupiah(r.monthlyPrice)}</td>
                  <td className={td}>
                    <Badge tone={ROOM_STATUS[r.status].tone} dot>{ROOM_STATUS[r.status].label}</Badge>
                  </td>
                  <td className={td}>
                    <div className="flex justify-end gap-2">
                      <Link to={`/kamar/${r.id}`} className={pill}>Detail</Link>
                      {canUpdate && <Link to={`/kamar/${r.id}/edit`} className={pill}>Edit</Link>}
                      {canDelete && (
                        <Form method="post">
                          <input type="hidden" name="roomId" value={r.id} />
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
            <EmptyState title="Kamar tidak ditemukan" description="Ubah filter atau tambah kamar baru." />
          )}
        </div>

        <ServerPagination page={result.page} pageSize={result.pageSize} total={result.total}
          totalPages={result.totalPages} itemLabel="kamar" hrefFor={href} />
      </section>
    </div>
  );
}