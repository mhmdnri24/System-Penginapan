import { Form, Link, useActionData, useLoaderData, useNavigation } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert, Badge, Button, Card, Field, Select } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { userActor, userErrorResponse } from "../../lib/user/user-helpers";
import { assignUserRole, getUserById, getUserFormOptions, setUserMembershipStatus } from "./services/user-service.server";

type Args = { request: Request; params: { userId?: string } };

export async function loader({ request, params }: Args) {
  const auth = await requirePermission(request, "users.view");
  const actor = userActor(request, auth);
  const [member, options] = await Promise.all([
    getUserById(actor, params.userId ?? ""),
    getUserFormOptions(actor),
  ]);
  return {
    member,
    options,
    canManage: auth.permissions.includes("users.manage"),
    currentMemberId: auth.memberId,
  };
}

export async function action({ request, params }: Args) {
  const auth = await requirePermission(request, "users.manage");
  const form = await request.formData();
  try {
    const intent = String(form.get("intent") ?? "");
    if (intent === "assign-role") {
      await assignUserRole(userActor(request, auth), params.userId ?? "", String(form.get("roleId") ?? ""));
      return { ok: true, message: "Role pengguna berhasil diperbarui." };
    }
    if (intent === "toggle-status") {
      await setUserMembershipStatus(userActor(request, auth), params.userId ?? "", form.get("isActive") === "true");
      return { ok: true, message: "Status keanggotaan berhasil diperbarui." };
    }
    return { ok: false, message: "Aksi tidak dikenal." };
  } catch (err) {
    return userErrorResponse(err);
  }
}

export default function UserDetailRoute() {
  const { member, options, canManage, currentMemberId } = useLoaderData<typeof loader>();
  const message = useActionData<{ ok?: boolean; message?: string }>();
  const busy = useNavigation().state !== "idle";
  const owner = member.roles.some((role) => role.code === "OWNER");
  const protectedMember = owner || member.id === currentMemberId;
  return (
    <div className="space-y-6">
      <PageHeader
        title={member.user.name}
        description="Detail akun dan keanggotaan pada organisasi aktif."
        actions={(canManage || member.id === currentMemberId) ? <Link to={"/pengaturan/pengguna/" + member.id + "/edit"} className="btn-primary inline-flex h-11 items-center rounded-full px-6 text-sm font-semibold">Edit profil</Link> : undefined}
      />
      {message?.message && <Alert tone={message.ok ? "success" : "danger"} title={message.message} />}
      <Card>
        <div className="grid gap-5 md:grid-cols-2">
          <div><p className="text-xs text-stone-500">Nama</p><p className="mt-1 font-semibold">{member.user.name}</p></div>
          <div><p className="text-xs text-stone-500">Email</p><p className="mt-1 font-semibold">{member.user.email}</p></div>
          <div><p className="text-xs text-stone-500">Telepon</p><p className="mt-1 font-semibold">{member.user.phone || "—"}</p></div>
          <div><p className="text-xs text-stone-500">Status akun global</p><Badge tone={member.user.isActive ? "mint" : "blush"} dot>{member.user.isActive ? "Aktif" : "Nonaktif"}</Badge></div>
          <div><p className="text-xs text-stone-500">Status keanggotaan</p><Badge tone={member.isActive ? "mint" : "blush"} dot>{member.isActive ? "Aktif" : "Nonaktif"}</Badge></div>
          <div><p className="text-xs text-stone-500">Bergabung</p><p className="mt-1 font-semibold">{new Date(member.createdAt).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}</p></div>
        </div>
      </Card>
      <Card>
        <h2 className="mb-4 font-bold text-brand">Role & keanggotaan</h2>
        <div className="mb-4 flex flex-wrap gap-2">
          {member.roles.length ? member.roles.map((role) => <Badge key={role.id} tone={role.code === "OWNER" ? "brand" : "mint"}>{role.name}</Badge>) : <Badge tone="neutral">Belum ada role</Badge>}
        </div>
        {canManage && !protectedMember && (
          <div className="flex flex-wrap items-end gap-3">
            <Form method="post" className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="intent" value="assign-role" />
              <Field label="Ubah role">
                <Select name="roleId" defaultValue={member.roles[0]?.id ?? ""} required>
                  <option value="">Pilih role</option>
                  {options.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                </Select>
              </Field>
              <Button type="submit" variant="secondary" disabled={busy || options.roles.length === 0}>Simpan role</Button>
            </Form>
            <Form method="post">
              <input type="hidden" name="intent" value="toggle-status" />
              <input type="hidden" name="isActive" value={String(!member.isActive)} />
              <Button type="submit" variant={member.isActive ? "danger" : "secondary"} disabled={busy || !member.user.isActive}>
                {member.isActive ? "Nonaktifkan keanggotaan" : "Aktifkan keanggotaan"}
              </Button>
            </Form>
          </div>
        )}
        {protectedMember && <p className="text-sm text-stone-500">{owner ? "Keanggotaan Owner dilindungi." : "Role dan status keanggotaan akun sendiri tidak dapat diubah di halaman ini."}</p>}
        {!member.user.isActive && <p className="mt-3 text-sm text-red-600">Akun global nonaktif. Keanggotaan tidak dapat diaktifkan sampai akun global dipulihkan.</p>}
      </Card>
      <div><Link to="/pengaturan/pengguna" className="soft inline-flex rounded-full px-5 py-2.5 text-sm font-semibold">Kembali ke daftar pengguna</Link></div>
    </div>
  );
}
