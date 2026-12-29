import { Form, Link, useLocation } from "react-router";
import { Icon } from "../../components/icon";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Select,
  Textarea,
} from "../../components/ui";
import { ServerPagination } from "../../components/ui/server-pagination";
import { icons } from "../../lib/icons";
import type {
  StructureKind,
  StructureListResult,
} from "./property-structure.server";

type Filters = {
  search: string;
  usage: string;
  sortBy: string;
  sortDir: string;
  pageSize: string;
};

type Props = {
  kind: StructureKind;
  title: string;
  basePath: string;
  result: StructureListResult;
  filters: Filters;
  options: {
    properties: { id: string; code: string; name: string }[];
    buildings: { id: string; label: string; propertyId: string }[];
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
    icon: "M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M15 10h.01M10 21v-5h4v5",
    tint: "bg-emerald-100 text-emerald-700",
  },
  {
    color: "blue",
    icon: icons.check,
    tint: "bg-blue-100 text-blue-700",
  },
  {
    color: "orange",
    icon: "M4 21V5l8-2v18M12 8l8 2v11M2 21h20",
    tint: "bg-amber-100 text-amber-700",
  },
  {
    color: "purple",
    icon: "M3 7v12M3 15h18v4M21 15v-3a3 3 0 00-3-3h-7v6",
    tint: "bg-violet-100 text-violet-700",
  },
] as const;

const copyByKind: Record<
  StructureKind,
  {
    singular: string;
    description: string;
    listDescription: string;
    searchPlaceholder: string;
    codeCol: string;
    parentCol: string;
    childUnit: string;
    stats: Array<{ label: string; note: string }>;
  }
> = {
  buildings: {
    singular: "Gedung",
    description:
      "Kelola data gedung pada setiap properti untuk mengorganisasi lantai dan unit kamar.",
    listDescription: "Lihat dan kelola semua gedung yang terdaftar.",
    searchPlaceholder: "Cari kode, nama gedung, atau properti...",
    codeCol: "Kode",
    parentCol: "Properti",
    childUnit: "lantai",
    stats: [
      { label: "Total Gedung", note: "Seluruh gedung terdaftar" },
      { label: "Gedung Berlantai", note: "Sudah memiliki lantai" },
      { label: "Properti Terdaftar", note: "Induk properti tersedia" },
      { label: "Total Lantai", note: "Akumulasi lantai di gedung" },
    ],
  },
  floors: {
    singular: "Lantai",
    description:
      "Kelola daftar lantai pada setiap gedung untuk penempatan kamar dan kapasitas unit.",
    listDescription: "Lihat dan kelola semua lantai yang terdaftar.",
    searchPlaceholder: "Cari nama lantai atau gedung...",
    codeCol: "Nomor",
    parentCol: "Properti & Gedung",
    childUnit: "kamar",
    stats: [
      { label: "Total Lantai", note: "Seluruh lantai terdaftar" },
      { label: "Lantai Terisi", note: "Sudah memiliki kamar" },
      { label: "Gedung Terdaftar", note: "Induk gedung tersedia" },
      { label: "Total Kamar", note: "Akumulasi kamar di lantai" },
    ],
  },
  "room-types": {
    singular: "Tipe Kamar",
    description:
      "Kelola kategori tipe kamar pada setiap properti sebagai acuan tarif dan fasilitas unit.",
    listDescription: "Lihat dan kelola semua tipe kamar yang terdaftar.",
    searchPlaceholder: "Cari nama tipe kamar, deskripsi, atau properti...",
    codeCol: "Kategori",
    parentCol: "Properti",
    childUnit: "kamar",
    stats: [
      { label: "Total Tipe Kamar", note: "Seluruh tipe kamar terdaftar" },
      { label: "Tipe Digunakan", note: "Terhubung ke unit kamar" },
      { label: "Properti Terdaftar", note: "Induk properti tersedia" },
      { label: "Total Kamar", note: "Unit kamar menggunakan tipe" },
    ],
  },
};

export function StructureManager({
  kind,
  title,
  basePath,
  result,
  filters,
  options,
  canCreate,
  canUpdate,
  canDelete,
  busy,
  message,
}: Props) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const editId = params.get("edit");
  const isCreating = params.get("create") === "1" && canCreate;
  const editing = editId
    ? result.items.find((item) => item.id === editId)
    : undefined;
  const showForm = Boolean(isCreating || (editing && canUpdate));

  const meta = copyByKind[kind];
  const s = result.statistics;

  const href = (patch: Record<string, string | number>) => {
    const next = new URLSearchParams({ ...filters, page: "1" });
    for (const [key, value] of Object.entries(patch)) {
      next.set(key, String(value));
    }
    return `${basePath}?${next}`;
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
    { ...meta.stats[0], value: s.totalItems, style: statStyles[0] },
    { ...meta.stats[1], value: s.usedItems, style: statStyles[1] },
    { ...meta.stats[2], value: s.parentCount, style: statStyles[2] },
    { ...meta.stats[3], value: s.totalChildren, style: statStyles[3] },
  ];

  const fields =
    kind === "buildings"
      ? ["propertyId", "code", "name"]
      : kind === "floors"
        ? ["buildingId", "floorNumber", "name"]
        : ["propertyId", "name", "description"];

  const fieldLabels: Record<string, string> = {
    propertyId: "Properti",
    buildingId: "Gedung",
    code: "Kode gedung",
    name: kind === "room-types" ? "Nama tipe kamar" : "Nama",
    floorNumber: "Nomor lantai",
    description: "Deskripsi",
  };

  const missingParent =
    (kind !== "floors" && options.properties.length === 0) ||
    (kind === "floors" && options.buildings.length === 0);

  const renderField = (
    field: string,
    values?: Record<string, string | number>,
  ) => (
    <Field
      key={field}
      label={fieldLabels[field]}
      required={field !== "description" && !(kind === "floors" && field === "name")}
      hint={
        field === "code"
          ? "Huruf, angka, - atau _"
          : field === "floorNumber"
            ? "Contoh: 1, 2, atau -1 untuk basement"
            : undefined
      }
      className={field === "description" ? "md:col-span-2" : undefined}
    >
      {field === "propertyId" ? (
        <Select
          name={field}
          required
          defaultValue={String(values?.[field] ?? "")}
        >
          <option value="">Pilih properti</option>
          {options.properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} · {p.name}
            </option>
          ))}
        </Select>
      ) : field === "buildingId" ? (
        <Select
          name={field}
          required
          defaultValue={String(values?.[field] ?? "")}
        >
          <option value="">Pilih gedung</option>
          {options.buildings.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </Select>
      ) : field === "description" ? (
        <Textarea
          name={field}
          rows={2}
          defaultValue={String(values?.[field] ?? "")}
          placeholder="Catatan fasilitas atau karakteristik tipe kamar..."
        />
      ) : (
        <Input
          name={field}
          type={field === "floorNumber" ? "number" : "text"}
          required={!(kind === "floors" && field === "name")}
          min={field === "floorNumber" ? -5 : undefined}
          max={field === "floorNumber" ? 200 : undefined}
          defaultValue={values?.[field] ?? ""}
          placeholder={
            field === "code"
              ? "GD-A"
              : field === "floorNumber"
                ? "1"
                : kind === "buildings"
                  ? "Gedung Utama"
                  : kind === "floors"
                    ? "Lantai Dasar (opsional)"
                    : "Deluxe AC"
          }
        />
      )}
    </Field>
  );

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
            <Link to="/properti" className="transition hover:text-emerald-600">
              Properti
            </Link>
            <Icon className="h-3 w-3" d={icons.chevronDown} />
            <span className="text-emerald-700">{title}</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500">
            {meta.description}
          </p>
        </div>
        {canCreate && (
          <Link
            to={isCreating ? basePath : `${basePath}?create=1`}
            className="btn-primary inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold shadow-lg shadow-emerald-500/20 transition hover:-translate-y-0.5"
          >
            <Icon className="h-4 w-4" d={icons.plus} /> Tambah{" "}
            {meta.singular.toLowerCase()}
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
        aria-label={`Ringkasan ${title.toLowerCase()}`}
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

      {showForm && (
        <section
          className="dashboard-card p-5 sm:p-6"
          aria-label={editing ? `Edit ${editing.name}` : `Tambah ${meta.singular}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                {editing
                  ? `Edit ${meta.singular}: ${editing.name}`
                  : `Tambah ${meta.singular} Baru`}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {editing
                  ? "Perbarui informasi master data dan simpan perubahan."
                  : "Lengkapi data berikut untuk menambahkan master data baru."}
              </p>
            </div>
            <Link
              to={basePath}
              className="inline-flex h-10 items-center justify-center rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
            >
              Batal
            </Link>
          </div>

          {missingParent && (
            <div className="mt-4">
              <Alert
                tone="danger"
                title={
                  kind === "floors"
                    ? "Belum ada gedung terdaftar. Tambahkan gedung terlebih dahulu sebelum menambah lantai."
                    : "Belum ada properti terdaftar. Tambahkan properti terlebih dahulu sebelum menambah data."
                }
              />
            </div>
          )}

          <Form
            key={editing ? `edit-${editing.id}` : "create"}
            method="post"
            className="mt-5 grid gap-4 md:grid-cols-3"
          >
            <input
              type="hidden"
              name="_intent"
              value={editing ? "update" : "create"}
            />
            {editing && <input type="hidden" name="id" value={editing.id} />}
            {fields.map((field) => renderField(field, editing?.editValues))}
            <div className="flex items-end gap-2 md:col-span-3">
              <Button
                type="submit"
                className="h-11 px-6"
                disabled={busy || (!editing && missingParent)}
              >
                {editing ? "Simpan perubahan" : `Simpan ${meta.singular.toLowerCase()}`}
              </Button>
              <Link
                to={basePath}
                className="inline-flex h-11 items-center justify-center rounded-full px-4 text-sm font-bold text-slate-500 transition hover:bg-slate-100"
              >
                Batal
              </Link>
            </div>
          </Form>
        </section>
      )}

      <section
        className="dashboard-card overflow-hidden"
        aria-label={`Daftar ${title.toLowerCase()}`}
      >
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              Daftar {title}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {meta.listDescription}
            </p>
          </div>
          <Form
            key={JSON.stringify(filters)}
            method="get"
            className="flex w-full flex-col gap-2 sm:flex-row xl:w-auto"
          >
            {(["usage", "sortBy", "sortDir", "pageSize"] as const).map(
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
              aria-label={`Cari ${title.toLowerCase()}`}
              icon={icons.search}
              defaultValue={filters.search}
              placeholder={meta.searchPlaceholder}
              className="w-full sm:min-w-64"
            />
            <Button type="submit" className="h-11 px-5" disabled={busy}>
              Cari
            </Button>
            <Link
              to={basePath}
              className="inline-flex h-11 items-center justify-center rounded-full px-4 text-sm font-bold text-slate-500 transition hover:bg-slate-100"
            >
              Reset
            </Link>
          </Form>
        </div>

        <div className="flex flex-col gap-3 px-5 pt-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <nav
            aria-label="Filter penggunaan"
            className="inset flex flex-wrap rounded-full p-1"
          >
            {[
              ["all", "Semua"],
              ["used", "Digunakan"],
              ["empty", "Kosong"],
            ].map(([value, label]) => (
              <Link
                key={value}
                to={href({ usage: value })}
                className={
                  filters.usage === value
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
            {meta.singular.toLowerCase()}
          </p>
        </div>

        <div
          aria-busy={busy}
          className={`m-5 mt-4 overflow-x-auto rounded-2xl border border-slate-100 transition-opacity sm:m-6 sm:mt-4 ${busy ? "opacity-50" : ""}`}
        >
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-slate-50/90">
              <tr>
                {sortHeader("name", meta.singular)}
                {sortHeader("code", meta.codeCol)}
                <th className={th}>{meta.parentCol}</th>
                <th className={th}>Kapasitas</th>
                <th className={th}>Status</th>
                {sortHeader("createdAt", "Tanggal dibuat")}
                {(canUpdate || canDelete) && (
                  <th className={`${th} text-right`}>Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {result.items.map((item) => (
                <tr key={item.id} className="transition hover:bg-slate-50/80">
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-100 to-teal-50 text-base font-extrabold text-emerald-700 ring-1 ring-emerald-100">
                        {item.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800">{item.name}</p>
                        <p className="mt-0.5 max-w-64 truncate text-xs text-slate-400">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-600">
                      {item.primary}
                    </span>
                  </td>
                  <td className={td}>
                    <p className="font-semibold text-slate-700">
                      {item.parent}
                    </p>
                  </td>
                  <td className={td}>
                    <span className="font-bold text-slate-700">
                      {item.childCount}
                    </span>
                    <span className="ml-1 text-xs text-slate-400">
                      {meta.childUnit}
                    </span>
                  </td>
                  <td className={td}>
                    <Badge
                      tone={item.childCount > 0 ? "mint" : "neutral"}
                      dot
                    >
                      {item.childCount > 0 ? "Digunakan" : "Kosong"}
                    </Badge>
                  </td>
                  <td
                    className={`${td} whitespace-nowrap text-xs font-medium text-slate-500`}
                  >
                    {new Date(item.createdAt).toLocaleDateString("id-ID", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      timeZone: "Asia/Jakarta",
                    })}
                  </td>
                  {(canUpdate || canDelete) && (
                    <td className={td}>
                      <div className="flex justify-end gap-2">
                        {canUpdate && (
                          <Link
                            to={`${basePath}?edit=${item.id}`}
                            className={actionLink}
                          >
                            Edit
                          </Link>
                        )}
                        {canDelete && (
                          <Form method="post">
                            <input
                              type="hidden"
                              name="_intent"
                              value="delete"
                            />
                            <input type="hidden" name="id" value={item.id} />
                            <button
                              type="submit"
                              disabled={busy}
                              className="inline-flex items-center justify-center rounded-full bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-100 disabled:opacity-50"
                            >
                              Hapus
                            </button>
                          </Form>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {result.items.length === 0 && (
            <EmptyState
              title={`${meta.singular} tidak ditemukan`}
              description="Coba ubah kata kunci pencarian, filter penggunaan, atau tambahkan data baru."
            />
          )}
        </div>

        <div className="border-t border-slate-100 px-5 py-4 sm:px-6">
          <ServerPagination
            page={result.page}
            pageSize={result.pageSize}
            total={result.total}
            totalPages={result.totalPages}
            itemLabel={meta.singular.toLowerCase()}
            hrefFor={href}
          />
        </div>
      </section>
    </div>
  );
}
