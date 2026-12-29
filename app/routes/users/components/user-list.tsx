import { Form, Link } from "react-router";
import { PageHeader } from "../../../components/page-header";
import { Icon } from "../../../components/icon";
import { Alert, Badge, Button, EmptyState, Input } from "../../../components/ui";
import { ServerPagination } from "../../../components/ui/server-pagination";
import { icons } from "../../../lib/icons";
import type { UserRecord } from "../types/user-types";

type Props = {
  result: {
    items: UserRecord[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    statistics: { total: number; active: number; inactive: number };
  };
  filters: { search: string; status: string; pageSize: string };
  canCreate: boolean;
  canEdit: boolean;
  currentMemberId: string;
  busy: boolean;
  message?: { ok?: boolean; message?: string };
};

const pill = "soft inline-flex items-center rounded-full px-4 py-1.5 text-xs font-semibold text-stone-700 hover:bg-bg";
const th = "px-4 py-3 text-left font-medium whitespace-nowrap";
const td = "px-4 py-3 align-middle";

export function UserList({ result, filters, canCreate, canEdit, currentMemberId, busy, message }: Props) {
  const href = (patch: Record<string, string | number>) => {
    const params = new URLSearchParams({ ...filters, page: "1" });
    for (const [key, value] of Object.entries(patch)) params.set(key, String(value));
    return "/pengaturan/pengguna?" + params.toString();
  };
  const stats = [
    ["Total anggota", result.statistics.total, icons.user],
    ["Aktif", result.statistics.active, icons.check],
    ["Nonaktif", result.statistics.inactive, icons.close],
  ] as const;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Manajemen Pengguna"
        description="Kelola akun, keanggotaan organisasi, dan role akses pengguna."
        actions={canCreate ? (
          <Link to="/pengaturan/pengguna/baru" className="btn-primary inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-semibold">
            <Icon d={icons.plus} /> Tambah pengguna
          </Link>
        ) : undefined}
      />
      {message?.message && <Alert tone={message.ok ? "success" : "danger"} title={message.message} />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {stats.map(([label, value, icon]) => (
          <article key={label} className="raised rounded-4xl p-5 md:p-6">
            <div className="flex items-center gap-4">
              <span className="inset grid h-12 w-12 shrink-0 place-items-center rounded-full"><Icon className="h-5 w-5" d={icon} /></span>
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
              <Link key={value} to={href({ status: value })} className={filters.status === value ? "nav-link nav-link-active" : "nav-link"}>{label}</Link>
            ))}
          </nav>
          <Form key={JSON.stringify(filters)} method="get" className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="status" value={filters.status} />
            <input type="hidden" name="pageSize" value={filters.pageSize} />
            <Input name="search" aria-label="Cari pengguna" icon={icons.search} defaultValue={filters.search} placeholder="Nama, email, atau telepon" className="w-full sm:w-72" />
            <Button type="submit" className="h-11" disabled={busy}>Cari</Button>
            <Link to="/pengaturan/pengguna" className={pill}>Reset</Link>
          </Form>
        </div>
        <div aria-busy={busy} className={"overflow-x-auto rounded-3xl border border-neutral-200 transition-opacity " + (busy ? "opacity-50" : "")}>
          <table className="w-full min-w-190 text-sm">
            <thead className="bg-bg text-xs text-stone-500">
              <tr>
                <th className={th}>Pengguna</th>
                <th className={th}>Role organisasi</th>
                <th className={th}>Status keanggotaan</th>
                <th className={th}>Bergabung</th>
                <th className={th + " text-right"}>Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {result.items.map((member) => (
                <tr key={member.id} className="hover:bg-bg/60">
                  <td className={td}>
                    <Link to={"/pengaturan/pengguna/" + member.id} className="font-semibold hover:text-brand">{member.user.name}</Link>
                    <p className="text-xs text-stone-500">{member.user.email}</p>
                    {member.user.phone && <p className="text-xs text-stone-500">{member.user.phone}</p>}
                  </td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-1">
                      {member.roles.length ? member.roles.map((role) => <Badge key={role.id} tone={role.code === "OWNER" ? "brand" : "mint"}>{role.name}</Badge>) : <Badge tone="neutral">Belum ada role</Badge>}
                    </div>
                  </td>
                  <td className={td}>
                    <Badge tone={member.isActive && member.user.isActive ? "mint" : "blush"} dot>
                      {member.user.isActive ? (member.isActive ? "Aktif" : "Nonaktif") : "Akun global nonaktif"}
                    </Badge>
                  </td>
                  <td className={td}>{new Date(member.createdAt).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}</td>
                  <td className={td}>
                    <div className="flex justify-end gap-2">
                      <Link to={"/pengaturan/pengguna/" + member.id} className={pill}>Detail</Link>
                      {(canEdit || member.id === currentMemberId) && <Link to={"/pengaturan/pengguna/" + member.id + "/edit"} className={pill}>Edit</Link> }
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {result.items.length === 0 && <EmptyState title="Pengguna tidak ditemukan" description="Ubah filter atau tambahkan pengguna baru." />}
        </div>
        <ServerPagination page={result.page} pageSize={result.pageSize} total={result.total} totalPages={result.totalPages} itemLabel="pengguna" hrefFor={href} />
      </section>
    </div>
  );
}
