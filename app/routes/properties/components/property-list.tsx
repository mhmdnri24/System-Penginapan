import { Form, Link } from "react-router";
import { PageHeader } from "../../../components/page-header";
import { Icon } from "../../../components/icon";
import { Alert, Badge, Button, EmptyState, Input, Select } from "../../../components/ui";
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

export function PropertyList({ result, filters, canCreate, canUpdate, canDelete, busy, message }: Props) {
  const s = result.statistics;
  const to = (patch: Record<string, string>) =>
    `/properti?${new URLSearchParams({ ...filters, page: "1", ...patch })}`;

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

      <section className="raised rounded-4xl p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Filter status" className="inset flex rounded-full p-1">
            {[["all", "Semua"], ["active", "Aktif"], ["inactive", "Nonaktif"]].map(([value, label]) => (
              <Link key={value} to={to({ status: value })}
                className={filters.status === value ? "nav-link nav-link-active" : "nav-link"}>
                {label}
              </Link>
            ))}
          </nav>

          <Form key={JSON.stringify(filters)} method="get" className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="status" value={filters.status} />
            <input type="hidden" name="pageSize" value={filters.pageSize} />
            <Input name="search" aria-label="Cari properti" icon={icons.search}
              defaultValue={filters.search} placeholder="Kode, nama, atau kota" className="w-full sm:w-64" />
            <Select name="sortBy" aria-label="Urutkan" defaultValue={filters.sortBy} className="w-44">
              <option value="createdAt">Tanggal dibuat</option>
              <option value="code">Kode</option>
              <option value="name">Nama</option>
              <option value="city">Kota</option>
              <option value="status">Status</option>
            </Select>
            <Select name="sortDir" aria-label="Arah urutan" defaultValue={filters.sortDir} className="w-32">
              <option value="desc">Menurun</option>
              <option value="asc">Menaik</option>
            </Select>
            <Button type="submit" className="h-11" disabled={busy}>Terapkan</Button>
            <Link to="/properti" className={pill}>Reset</Link>
          </Form>
        </div>

        {result.items.length === 0 ? (
          <EmptyState title="Properti tidak ditemukan" description="Ubah kata kunci atau filter status." />
        ) : (
          <ul className="mt-4 space-y-2">
            {result.items.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-4 rounded-3xl border border-neutral-200 p-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-mint text-lg font-semibold text-brand">
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-48 flex-1">
                  <Link to={`/properties/${p.id}`} className="font-semibold hover:text-brand">{p.name}</Link>
                  <p className="text-xs text-stone-500">
                    {p.code}, {[p.city, p.province].filter(Boolean).join(", ") || "lokasi belum diisi"}
                  </p>
                </div>
                <p className="text-xs text-stone-500">
                  {p.buildingCount} gedung, {p.roomTypeCount} tipe kamar
                </p>
                <Badge tone={p.status === "active" ? "mint" : "neutral"} dot>
                  {p.status === "active" ? "Aktif" : "Nonaktif"}
                </Badge>
                <div className="flex flex-wrap gap-2">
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
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
          <p>{result.total} properti, halaman {result.page} dari {Math.max(1, result.totalPages)}</p>
          <div className="flex gap-2">
            {result.page > 1 && <Link className={pill} to={to({ page: String(result.page - 1) })}>Sebelumnya</Link>}
            {result.page < result.totalPages && <Link className={pill} to={to({ page: String(result.page + 1) })}>Berikutnya</Link>}
          </div>
        </div>
      </section>
    </div>
  );
}