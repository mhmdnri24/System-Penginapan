import { redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { extractUserFormData, userActor, userErrorResponse } from "../../lib/user/user-helpers";
import { UserForm } from "./components/user-form";
import { createUser, getUserFormOptions } from "./services/user-service.server";

export async function loader({ request }: { request: Request }) {
  const auth = await requirePermission(request, "users.manage");
  return { options: await getUserFormOptions(userActor(request, auth)) };
}

export async function action({ request }: { request: Request }) {
  const auth = await requirePermission(request, "users.manage");
  try {
    const member = await createUser(userActor(request, auth), extractUserFormData(await request.formData()));
    return redirect("/pengaturan/pengguna/" + member.id);
  } catch (err) {
    return userErrorResponse(err);
  }
}

export default function UserNewRoute() {
  const { options } = useLoaderData<typeof loader>();
  const actionData = useActionData<{ message?: string }>();
  const busy = useNavigation().state !== "idle";
  return (
    <div className="space-y-6">
      <PageHeader title="Tambah Pengguna" description="Tambahkan akun sebagai anggota organisasi dan tentukan role aksesnya." />
      {actionData?.message && <Alert tone="danger" title={actionData.message} />}
      <UserForm options={options} cancelTo="/pengaturan/pengguna" busy={busy} />
    </div>
  );
}
