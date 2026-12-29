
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

const pill =
  "inline-flex items-center justify-center rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 shadow-sm transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700";

const th = "whitespace-nowrap px-5 py-4 text-left text-xs font-bold uppercase tracking-wide text-slate-500";
const td = "px-5 py-4 align-middle";

export function UserList({
  result,
  filters,
  canCreate,
  canEdit,
  currentMemberId,
  busy,
  message,
}: Props) {
  const href = (patch: Record<string, string | number>) => {
    const params = new URLSearchParams({ ...filters, page: "1" });
    for (const [key, value] of Object.entries(patch)) {
      params.set(key, String(value));
    }
    return "/pengaturan/pengguna?" + params.toString();
  };

  const stats = [
    {
      label: "Total anggota",
      value: result.statistics.total,
      icon: icons.user,
      color: "kpi-green",
    },
    {
      label: "Anggota aktif",
      value: result.statistics.active,
      icon: icons.check,
      color: "kpi-blue",
    },
    {
      label: "Anggota nonaktif",
      value: result.statistics.inactive,
      icon: icons.close,
      color: "kpi-orange",
    },
  ] as const;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen Pengguna"
        description="Kelola akun, keanggotaan organisasi, dan role akses pengguna."
        actions={
          canCreate ? (
            <Link
              to="/pengaturan/pengguna/baru"
              className="btn-primary inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-bold shadow-sm transition hover:-translate-y-0.5"
            >
              <Icon d={icons.plus} className="h-4 w-4" />
              Tambah pengguna
            </Link>
          ) : undefined
        }
      />

      {message?.message && (
        <Alert tone={message.ok ? "success" : "danger"} title={message.message} />
      )}

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {stats.map((item) => (
          <article
            key={item.label}
            className={`dashboard-card dashboard-kpi ${item.color}`}
          >
            <div className="relative z-10 flex items-center gap-4">
              <span className="kpi-icon shrink-0">
                <Icon d={item.icon} className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-500">
                  {item.label}
                </p>
                <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-800">
                  {item.value.toLocaleString("id-ID")}
                </p>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* User table */}
      <section className="dashboard-card space-y-5 p-4 md:p-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="sec-title">Daftar Pengguna</h2>
            <p className="sub mt-1">
              Informasi anggota dan hak akses organisasi.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <nav
              aria-label="Filter status"
              className="inset flex w-fit rounded-full p-1"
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

            <Form
              key={JSON.stringify(filters)}
              method="get"
              className="flex flex-wrap items-center gap-2"
            >
              <input type="hidden" name="status" value={filters.status} />
              <input type="hidden" name="pageSize" value={filters.pageSize} />

              <Input
                name="search"
                aria-label="Cari pengguna"
                icon={icons.search}
                defaultValue={filters.search}
                placeholder="Nama, email, atau telepon"
                className="w-full sm:w-64"
              />

              <Button type="submit" className="h-11" disabled={busy}>
                <Icon d={icons.search} className="mr-1 h-4 w-4" />
                Cari
              </Button>

              <Link to="/pengaturan/pengguna" className={pill}>
                Reset
              </Link>
            </Form>
          </div>
        </div>

        <div
          aria-busy={busy}
          className={
            "overflow-x-auto rounded-2xl border border-slate-200/80 transition-opacity " +
            (busy ? "opacity-50" : "")
          }
        >
          <table className="w-full min-w-[850px] text-sm">
            <thead className="bg-slate-50/90">
              <tr>
                <th className={th}>Pengguna</th>
                <th className={th}>Role organisasi</th>
                <th className={th}>Status keanggotaan</th>
                <th className={th}>Bergabung</th>
                <th className={th + " text-right"}>Aksi</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {result.items.map((member) => (
                <tr
                  key={member.id}
                  className="transition-colors hover:bg-emerald-50/30"
                >
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                        <Icon d={icons.user} className="h-5 w-5" />
                      </span>

                      <div className="min-w-0">
                        <Link
                          to={"/pengaturan/pengguna/" + member.id}
                          className="font-bold text-slate-800 transition hover:text-emerald-600"
                        >
                          {member.user.name}
                        </Link>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {member.user.email}
                        </p>
                        {member.user.phone && (
                          <p className="mt-0.5 text-xs text-slate-400">
                            {member.user.phone}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className={td}>
                    <div className="flex flex-wrap gap-1.5">
                      {member.roles.length ? (
                        member.roles.map((role) => (
                          <Badge
                            key={role.id}
                            tone={role.code === "OWNER" ? "brand" : "mint"}
                          >
                            {role.name}
                          </Badge>
                        ))
                      ) : (
                        <Badge tone="neutral">Belum ada role</Badge>
                      )}
                    </div>
                  </td>

                  <td className={td}>
                    <Badge
                      tone={
                        member.isActive && member.user.isActive
                          ? "mint"
                          : "blush"
                      }
                      dot
                    >
                      {!member.user.isActive
                        ? "Akun global nonaktif"
                        : member.isActive
                          ? "Aktif"
                          : "Nonaktif"}
                    </Badge>
                  </td>

                  <td className={td}>
                    <span className="font-medium text-slate-600">
                      {new Date(member.createdAt).toLocaleDateString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </td>

                  <td className={td}>
                    <div className="flex justify-end gap-2">
                      <Link
                        to={"/pengaturan/pengguna/" + member.id}
                        className={pill}
                      >
                        Detail
                      </Link>

                      {(canEdit || member.id === currentMemberId) && (
                        <Link
                          to={"/pengaturan/pengguna/" + member.id + "/edit"}
                          className={pill}
                        >
                          Edit
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {result.items.length === 0 && (
            <EmptyState
              title="Pengguna tidak ditemukan"
              description="Ubah filter atau tambahkan pengguna baru."
            />
          )}
        </div>

        <ServerPagination
          page={result.page}
          pageSize={result.pageSize}
          total={result.total}
          totalPages={result.totalPages}
          itemLabel="pengguna"
          hrefFor={href}
        />
      </section>
    </div>
  );
}
