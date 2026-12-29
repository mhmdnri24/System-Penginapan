import { redirect, useLoaderData, useActionData } from "react-router";
import { requirePermission } from "../../lib/auth.server";
import { getStructureOptions, listStructures, saveStructure, deleteStructure, StructureError, structureMeta, ensureStructurePermissions } from "../../modules/property-structure/property-structure.server";
import { StructureManager } from "../../modules/property-structure/structure-manager";
const kind = "room-types" as const;
export async function loader({ request }: { request: Request }) {
 await ensureStructurePermissions();
 const auth = await requirePermission(request, "room_types.view"); const url = new URL(request.url);
 const [items, options] = await Promise.all([listStructures(kind, auth.organization.id, url.searchParams.get("search") ?? ""), getStructureOptions(auth.organization.id)]);
 return { title: structureMeta(kind).title, items, options, search: url.searchParams.get("search") ?? "", canCreate: auth.permissions.includes("room_types.create"), canUpdate: auth.permissions.includes("room_types.update"), canDelete: auth.permissions.includes("room_types.delete") };
}
export async function action({ request }: { request: Request }) {
 const form = await request.formData(); const intent = String(form.get("_intent")); const auth = await requirePermission(request, intent === "delete" ? "room_types.delete" : intent === "update" ? "room_types.update" : "room_types.create");
 try { if (intent === "delete") await deleteStructure(kind, auth.organization.id, auth.user.id, String(form.get("id")), { ipAddress: request.headers.get("x-forwarded-for") ?? undefined, userAgent: request.headers.get("user-agent") ?? undefined }); else await saveStructure(kind, auth.organization.id, auth.user.id, Object.fromEntries([...form].filter(([k]) => !["_intent","id"].includes(k))), intent === "update" ? String(form.get("id")) : undefined, { ipAddress: request.headers.get("x-forwarded-for") ?? undefined, userAgent: request.headers.get("user-agent") ?? undefined }); return redirect("/properti/tipe-kamar"); } catch(e) { return { error: e instanceof StructureError ? e.message : "Operasi tipe kamar gagal." }; }
}
export default function RoomTypesRoute() { const data = useLoaderData<typeof loader>(); const actionData = useActionData<typeof action>(); return <StructureManager kind={kind} {...data} error={actionData?.error}/>; }
