import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import type { Route } from "./+types/roles";
import { PageHeader } from "../components/page-header";
import { Alert, Badge, Button, Card, Field, Input } from "../components/ui";
import { requirePermission } from "../lib/auth.server";
import { prisma } from "../lib/db.server";
import { PERMISSION_DEFINITIONS } from "../lib/permissions.server";



export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requirePermission(request, "roles.view");
  // Sinkronkan katalog agar organisasi lama juga melihat permission terbaru.
  await Promise.all(PERMISSION_DEFINITIONS.map(([code, module, name]) =>
    prisma.permission.upsert({ where: { code }, update: { module, name }, create: { code, module, name } }),
  ));
  const [roles, permissions] = await Promise.all([
    prisma.role.findMany({
      where: { organizationId: auth.organization.id }, orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      include: { permissions: { include: { permission: { select: { id: true, code: true } } }, orderBy: { permission: { module: "asc" } } }, _count: { select: { members: true } } },
    }),
    prisma.permission.findMany({ orderBy: [{ module: "asc" }, { name: "asc" }], select: { id: true, code: true, module: true, name: true, description: true } }),
  ]);
  return { roles: roles.map((role) => ({ ...role, permissionCodes: role.permissions.map((item) => item.permission.code) })), permissions, canManage: auth.permissions.includes("roles.manage") };
}

export async function action({ request }: Route.ActionArgs) {
  const auth = await requirePermission(request, "roles.manage");
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  if (intent === "create") {
    const name = String(formData.get("name") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const codes = formData.getAll("permissions").map(String);
    if (name.length < 2) return { ok: false, message: "Nama role minimal 2 karakter." };
    const permissions = await prisma.permission.findMany({ where: { code: { in: codes } }, select: { id: true } });
    const code = name.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 80);
    if (!code || code === "OWNER") return { ok: false, message: "Nama role tersebut tidak dapat digunakan." };
    try {
      await prisma.role.create({ data: { organizationId: auth.organization.id, name, code, description: description || null, permissions: { create: permissions.map(({ id }) => ({ permission: { connect: { id } } })) } } });
      return { ok: true, message: "Role berhasil dibuat." };
    } catch {
      return { ok: false, message: "Role tidak dapat dibuat. Pastikan nama role belum digunakan." };
    }
  }

  if (intent === "update") {
    const roleId = String(formData.get("roleId") ?? "");
    const name = String(formData.get("name") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const codes = formData.getAll("permissions").map(String);
    const role = await prisma.role.findFirst({ where: { id: roleId, organizationId: auth.organization.id } });
    if (!role) return { ok: false, message: "Role tidak ditemukan." };
    if (role.code === "OWNER") return { ok: false, message: "Permission Owner tidak dapat diubah." };
    if (name.length < 2) return { ok: false, message: "Nama role minimal 2 karakter." };
    const permissions = await prisma.permission.findMany({ where: { code: { in: codes } }, select: { id: true } });
    try {
      await prisma.$transaction(async (tx) => {
        await tx.role.update({ where: { id: role.id }, data: { name, description: description || null } });
        await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
        if (permissions.length) await tx.rolePermission.createMany({ data: permissions.map(({ id }) => ({ roleId: role.id, permissionId: id })) });
      });
      return { ok: true, message: "Role dan permission berhasil diperbarui." };
    } catch {
      return { ok: false, message: "Role gagal diperbarui." };
    }
  }

  if (intent === "delete") {
    const roleId = String(formData.get("roleId") ?? "");
    const role = await prisma.role.findFirst({ where: { id: roleId, organizationId: auth.organization.id }, include: { _count: { select: { members: true } } } });
    if (!role) return { ok: false, message: "Role tidak ditemukan." };
    if (role.code === "OWNER" || role.isDefault) return { ok: false, message: "Role utama tidak dapat dihapus." };
    if (role._count.members > 0) return { ok: false, message: "Role masih digunakan oleh anggota. Pindahkan anggota ke role lain terlebih dahulu." };
    await prisma.role.delete({ where: { id: role.id } });
    return { ok: true, message: "Role berhasil dihapus." };
  }

  return { ok: false, message: "Aksi tidak dikenal." };
}

export default function RolesRoute() {
  const { roles, permissions, canManage } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const groups = permissions.reduce<Record<string, typeof permissions>>((result, permission) => {
    (result[permission.module] ??= []).push(permission);
    return result;
  }, {});

  return <div className="space-y-6">
    <PageHeader title="Role & Permission" description="Atur hak akses setiap role di dalam organisasi." />
    {actionData?.message && <Alert tone={actionData.ok ? "success" : "danger"} title={actionData.message} />}
    {canManage && <Card>
      <h2 className="font-bold text-brand mb-4">Buat role baru</h2>
      <Form method="post" className="space-y-4">
        <input type="hidden" name="intent" value="create" />
        <div className="grid gap-4 md:grid-cols-2"><Field label="Nama role" required><Input name="name" placeholder="Contoh: Staff Operasional" required minLength={2}/></Field><Field label="Deskripsi"><Input name="description" placeholder="Deskripsi tanggung jawab role"/></Field></div>
        <PermissionPicker groups={groups}/>
        <div className="flex justify-end"><Button type="submit" loading={busy}>Buat Role</Button></div>
      </Form>
    </Card>}
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h2 className="font-bold text-brand">Role organisasi</h2><Badge tone="neutral">{roles.length} role</Badge></div>
      {roles.map((role) => <Card key={role.id}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4"><div><div className="flex items-center gap-2"><h3 className="font-bold text-stone-800">{role.name}</h3>{role.code === "OWNER" ? <Badge tone="brand">Owner</Badge> : role.isDefault ? <Badge tone="cream">Default</Badge> : <Badge tone="mint">Custom</Badge>}</div><p className="text-xs text-stone-500 mt-1">{role.description || "Tidak ada deskripsi"} · {role._count.members} anggota</p></div><Badge tone="neutral">{role.permissionCodes.length} permission</Badge></div>
        {role.code === "OWNER" ? <div className="rounded-xl bg-mint/30 p-3 text-sm text-stone-600">Owner memiliki seluruh permission dan tidak dapat diedit atau dihapus.</div> : !canManage ? <p className="text-xs text-stone-500">Kamu memiliki akses lihat saja untuk konfigurasi role.</p> : <>
          <Form key={`${role.id}-${role.permissionCodes.join(",")}`} method="post" className="space-y-4"><input type="hidden" name="intent" value="update"/><input type="hidden" name="roleId" value={role.id}/>
            <div className="grid gap-4 md:grid-cols-2"><Field label="Nama role"><Input name="name" defaultValue={role.name} required minLength={2}/></Field><Field label="Deskripsi"><Input name="description" defaultValue={role.description ?? ""} placeholder="Deskripsi role"/></Field></div>
            <PermissionPicker groups={groups} selected={role.permissionCodes} name="permissions"/>
            <div className="flex flex-wrap justify-end gap-2"><Button type="submit" variant="secondary" size="sm" loading={busy}>Simpan Perubahan</Button></div>
          </Form>
          <Form method="post" className="mt-3 flex justify-end" onSubmit={(event) => { if (!confirm(`Hapus role ${role.name}?`)) event.preventDefault(); }}><input type="hidden" name="intent" value="delete"/><input type="hidden" name="roleId" value={role.id}/><Button type="submit" variant="danger" size="sm" disabled={role._count.members > 0 || busy}>Hapus Role</Button></Form>
        </>}
      </Card>)}
    </div>
  </div>;
}

function PermissionPicker({ groups, selected = [], name = "permissions" }: { groups: Record<string, { id: string; code: string; module: string; name: string; description: string | null }[] | undefined>; selected?: string[]; name?: string }) {
  return <div className="space-y-3"><p className="sub text-stone-700">Permission</p><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{Object.entries(groups).map(([module, items]) => <section key={module} className="rounded-2xl bg-surf p-3"><h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-brand">{module.replaceAll("_", " ")}</h4><div className="space-y-2">{items?.map((permission) => <label key={permission.id} className="flex items-start gap-2 text-sm text-stone-700"><input type="checkbox" name={name} value={permission.code} defaultChecked={selected.includes(permission.code)} className="mt-0.5 accent-[var(--accent)]"/><span>{permission.name}<small className="block text-[10px] text-stone-400">{permission.code}</small></span></label>)}</div></section>)}</div></div>;
}
