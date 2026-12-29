import { redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { requirePermission } from "../../lib/auth.server";
import { userActor, userErrorResponse } from "../../lib/user/user-helpers";
import { UserList } from "./components/user-list";
import { listUsers, setUserMembershipStatus } from "./services/user-service.server";

export async function loader({ request }: { request: Request }) {
  const auth = await requirePermission(request, "users.view");
  const url = new URL(request.url);
  const params = url.searchParams;
  const filters = {
    search: params.get("search") ?? "",
    status: params.get("status") ?? "all",
    pageSize: String([10, 20, 50].find((size) => size === Number(params.get("pageSize"))) ?? 10),
  };
  const result = await listUsers(userActor(request, auth), { ...filters, page: params.get("page") ?? 1 });
  if (result.page > result.totalPages) {
    params.set("page", String(result.totalPages));
    throw redirect("/pengaturan/pengguna?" + params.toString());
  }
  return {
    result,
    filters,
    canCreate: auth.permissions.includes("users.manage"),
    canEdit: auth.permissions.includes("users.manage"),
    currentMemberId: auth.memberId,
  };
}

export async function action({ request }: { request: Request }) {
  const auth = await requirePermission(request, "users.manage");
  const form = await request.formData();
  try {
    await setUserMembershipStatus(
      userActor(request, auth),
      String(form.get("memberId") ?? ""),
      form.get("isActive") === "true",
    );
    return { ok: true, message: "Status keanggotaan berhasil diperbarui." };
  } catch (err) {
    return userErrorResponse(err);
  }
}

export default function UsersIndexRoute() {
  const loaded = useLoaderData<typeof loader>();
  const message = useActionData<{ ok?: boolean; message?: string }>();
  const busy = useNavigation().state !== "idle";
  return <UserList {...loaded} message={message} busy={busy} />;
}
