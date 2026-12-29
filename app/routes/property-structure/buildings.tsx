import { redirect, useLoaderData, useActionData } from "react-router";
import { requirePermission } from "../../lib/auth.server";
import { getStructureOptions, listStructures, saveStructure, deleteStructure, StructureError, structureMeta, ensureStructurePermissions } from "../../modules/property-structure/property-structure.server";
import { StructureManager } from "../../modules/property-structure/structure-manager";
const kind = "buildings" as const;
export async function loader({ request }: { request: Request }) {
 await ensureStructurePermissions();
 const auth = await requirePermission(request, "buildings.view"); const url = new URL(request.url);
 const [items, options] = await Promise.all([listStructures(kind, auth.organization.id, url.searchParams.get("search") ?? ""), getStructureOptions(auth.organization.id)]);
 return { title: structureMeta(kind).title, items, options, search: url.searchParams.get("search") ?? "", canCreate: auth.permissions.includes("buildings.create"), canUpdate: auth.permissions.includes("buildings.update"), canDelete: auth.permissions.includes("buildings.delete") };
}
export async function action({ request }: { request: Request }) {
 const form = await request.formData(); const intent = String(form.get("_intent")); const auth = await requirePermission(request, intent === "delete" ? "buildings.delete" : intent === "update" ? "buildings.update" : "buildings.create");
 try { if (intent === "delete") await deleteStructure(kind, auth.organization.id, auth.user.id, String(form.get("id")), { ipAddress: request.headers.get("x-forwarded-for") ?? undefined, userAgent: request.headers.get("user-agent") ?? undefined }); else await saveStructure(kind, auth.organization.id, auth.user.id, Object.fromEntries([...form].filter(([k]) => !["_intent","id"].includes(k))), intent === "update" ? String(form.get("id")) : undefined, { ipAddress: request.headers.get("x-forwarded-for") ?? undefined, userAgent: request.headers.get("user-agent") ?? undefined }); return redirect("/properti/gedung"); } catch(e) { return { error: e instanceof StructureError ? e.message : "Operasi gedung gagal." }; }
}
export default function BuildingsRoute() { const data = useLoaderData<typeof loader>(); const actionData = useActionData<typeof action>(); return <StructureManager kind={kind} {...data} error={actionData?.error}/>; }
