import {
  data,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { requirePermission } from "../../lib/auth.server";
import {
  deleteStructure,
  ensureStructurePermissions,
  getStructureOptions,
  listStructures,
  saveStructure,
  StructureError,
  structureMeta,
} from "../../modules/property-structure/property-structure.server";
import { StructureManager } from "../../modules/property-structure/structure-manager";

const kind = "floors" as const;
const basePath = "/properti/lantai";

const savedMessages: Record<string, string> = {
  create: "Lantai baru berhasil ditambahkan.",
  update: "Data lantai berhasil diperbarui.",
  delete: "Lantai berhasil dihapus.",
};

export async function loader({ request }: { request: Request }) {
  await ensureStructurePermissions();
  const auth = await requirePermission(request, "floors.view");
  const url = new URL(request.url);

  const filters = {
    search: url.searchParams.get("search") ?? "",
    usage: url.searchParams.get("usage") ?? "all",
    sortBy: url.searchParams.get("sortBy") ?? "createdAt",
    sortDir: url.searchParams.get("sortDir") ?? "desc",
    page: String(
      Math.max(1, Math.trunc(Number(url.searchParams.get("page"))) || 1),
    ),
    pageSize: String(
      [8, 16, 32].find((n) => n === Number(url.searchParams.get("pageSize"))) ??
        8,
    ),
  };

  const [result, options] = await Promise.all([
    listStructures(kind, auth.organization.id, filters),
    getStructureOptions(auth.organization.id),
  ]);

  const lastPage = Math.max(1, result.totalPages);
  if (result.page > lastPage) {
    url.searchParams.set("page", String(lastPage));
    throw redirect(`${basePath}${url.search}`);
  }

  const saved = url.searchParams.get("saved");
  return {
    title: structureMeta(kind).title,
    basePath,
    result,
    filters,
    options,
    savedMessage: saved ? savedMessages[saved] : undefined,
    canCreate: auth.permissions.includes("floors.create"),
    canUpdate: auth.permissions.includes("floors.update"),
    canDelete: auth.permissions.includes("floors.delete"),
  };
}

export async function action({ request }: { request: Request }) {
  const form = await request.formData();
  const intent = String(form.get("_intent") ?? "");
  const auth = await requirePermission(
    request,
    intent === "delete"
      ? "floors.delete"
      : intent === "update"
        ? "floors.update"
        : "floors.create",
  );

  try {
    if (intent === "delete") {
      await deleteStructure(
        kind,
        auth.organization.id,
        auth.user.id,
        String(form.get("id")),
        {
          ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
          userAgent: request.headers.get("user-agent") ?? undefined,
        },
      );
      return redirect(`${basePath}?saved=delete`);
    }

    await saveStructure(
      kind,
      auth.organization.id,
      auth.user.id,
      Object.fromEntries([...form].filter(([k]) => !["_intent", "id"].includes(k))),
      intent === "update" ? String(form.get("id")) : undefined,
      {
        ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
        userAgent: request.headers.get("user-agent") ?? undefined,
      },
    );
    return redirect(`${basePath}?saved=${intent === "update" ? "update" : "create"}`);
  } catch (e) {
    return data(
      {
        ok: false,
        message:
          e instanceof StructureError ? e.message : "Operasi lantai gagal.",
      },
      { status: e instanceof StructureError ? e.status : 500 },
    );
  }
}

export default function FloorsRoute() {
  const { savedMessage, ...loaded } = useLoaderData<typeof loader>();
  const actionData = useActionData<{ ok?: boolean; message?: string }>();
  const busy = useNavigation().state !== "idle";
  const message =
    actionData ?? (savedMessage ? { ok: true, message: savedMessage } : undefined);
  return (
    <StructureManager kind={kind} {...loaded} busy={busy} message={message} />
  );
}
