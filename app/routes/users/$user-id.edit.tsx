import { redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { extractUserFormData, userActor, userErrorResponse } from "../../lib/user/user-helpers";
import { UserForm } from "./components/user-form";
import { getUserById, getUserFormOptions, updateUserProfile } from "./services/user-service.server";

type Args = { request: Request; params: { userId?: string } };

export async function loader({ request, params }: Args) {
  const auth = await requirePermission(request, "users.view");
  const actor = userActor(request, auth);
  const [member, options] = await Promise.all([
    getUserById(actor, params.userId ?? ""),
    getUserFormOptions(actor),
  ]);
  if (!auth.permissions.includes("users.manage") && member.id !== auth.memberId) {
    throw new Response("Anda tidak memiliki izin untuk mengubah pengguna ini.", { status: 403 });
  }
  return { member, options };
}

export async function action({ request, params }: Args) {
  const auth = await requirePermission(request, "users.view");
  const actor = userActor(request, auth);
  const member = await getUserById(actor, params.userId ?? "");
  if (!auth.permissions.includes("users.manage") && member.id !== auth.memberId) {
    throw new Response("Anda tidak memiliki izin untuk mengubah pengguna ini.", { status: 403 });
  }
  try {
    await updateUserProfile(actor, member.id, extractUserFormData(await request.formData()));
    return redirect("/pengaturan/pengguna/" + member.id);
  } catch (err) {
    return userErrorResponse(err);
  }
}

export default function UserEditRoute() {
  const { member, options } = useLoaderData<typeof loader>();
  const actionData = useActionData<{ message?: string }>();
  const busy = useNavigation().state !== "idle";
  return (
    <div className="space-y-6">
      <PageHeader title="Edit Profil Pengguna" description="Perbarui nama dan nomor telepon akun." />
      {actionData?.message && <Alert tone="danger" title={actionData.message} />}
      <UserForm options={options} defaultValues={member} cancelTo={"/pengaturan/pengguna/" + member.id} busy={busy} />
    </div>
  );
}
