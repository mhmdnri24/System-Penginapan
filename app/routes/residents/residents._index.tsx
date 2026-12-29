import { redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { requirePermission } from "../../lib/auth.server";
import { residentActor, residentErrorResponse } from "../../lib/resident/resident-helpers";
import { ResidentList } from "./components/resident-list";
import { listResidents, setResidentStatus } from "./services/resident-service.server";

export async function loader({ request }: { request: Request }) {
  const auth = await requirePermission(request, "residents.view");
  const url = new URL(request.url);
  const p = url.searchParams;
  const filters = {
    search: p.get("search") ?? "",
    status: p.get("status") ?? "all",
    sortBy: p.get("sortBy") ?? "createdAt",
    sortDir: p.get("sortDir") ?? "desc",
    pageSize: String([8, 16, 32].find((n) => n === Number(p.get("pageSize"))) ?? 8),
  };

  const result = await listResidents(residentActor(request, auth), { ...filters, page: p.get("page") ?? 1 });
  if (result.page > result.totalPages) {
    p.set("page", String(result.totalPages));
    throw redirect(`/penghuni${url.search}`);
  }

  return {
    result,
    filters,
    canCreate: auth.permissions.includes("residents.create"),
    canUpdate: auth.permissions.includes("residents.update"),
    canDelete: auth.permissions.includes("residents.delete"),
  };
}

export async function action({ request }: { request: Request }) {
  const auth = await requirePermission(request, "residents.delete");
  const form = await request.formData();
  try {
    const status = form.get("nextStatus") === "active" ? "active" : "inactive";
    await setResidentStatus(residentActor(request, auth), String(form.get("residentId")), status);
    return { ok: true, message: "Status penghuni berhasil diubah." };
  } catch (err) {
    return residentErrorResponse(err);
  }
}

export default function ResidentsIndexRoute() {
  const loaded = useLoaderData<typeof loader>();
  const message = useActionData<{ ok?: boolean; message?: string }>();
  const busy = useNavigation().state !== "idle";
  return <ResidentList {...loaded} message={message} busy={busy} />;
}