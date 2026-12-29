import { data, useActionData, useLoaderData, useNavigation } from "react-router";
import { requirePermission } from "../../lib/auth.server";
import { UtilityList } from "./components/utility-list";
import { createUtilityConfig, createUtilityMeter, createUtilityReading, confirmUtilityReading, getUtilityDashboard, setUtilityConfigStatus, setUtilityMeterStatus } from "./services/utility-service.server";
import { UtilityDomainError } from "./types/utility-types";
import type { UtilityActorContext } from "./types/utility-types";

const actor = (request: Request, auth: Awaited<ReturnType<typeof requirePermission>>): UtilityActorContext => ({
  organizationId: auth.organization.id, userId: auth.user.id,
  ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
  userAgent: request.headers.get("user-agent") ?? undefined,
});

export async function loader({ request }: { request: Request }) {
  const auth = await requirePermission(request, "utilities.view");
  const dashboard = await getUtilityDashboard(actor(request, auth));
  return {
    dashboard,
    canManage: auth.permissions.includes("utilities.manage"),
  };
}

export async function action({ request }: { request: Request }) {
  const auth = await requirePermission(request, "utilities.manage");
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const value = (key: string) => String(form.get(key) ?? "");
  try {
    const ctx = actor(request, auth);
    if (intent === "create-config") await createUtilityConfig(ctx, Object.fromEntries(form));
    else if (intent === "create-meter") await createUtilityMeter(ctx, Object.fromEntries(form));
    else if (intent === "create-reading") await createUtilityReading(ctx, Object.fromEntries(form));
    else if (intent === "toggle-config") await setUtilityConfigStatus(ctx, value("id"), value("nextStatus") === "true");
    else if (intent === "toggle-meter") await setUtilityMeterStatus(ctx, value("id"), value("nextStatus") === "true");
    else if (intent === "confirm-reading") await confirmUtilityReading(ctx, value("id"));
    else return data({ ok: false, message: "Aksi tidak dikenal." }, { status: 400 });
    return { ok: true, message: "Data utilitas berhasil disimpan." };
  } catch (error) {
    if (error instanceof UtilityDomainError) return data({ ok: false, message: error.message }, { status: error.status });
    return data({ ok: false, message: error instanceof Error ? error.message : "Operasi utilitas gagal." }, { status: 400 });
  }
}

export default function UtilitiesIndexRoute() {
  const loaded = useLoaderData<typeof loader>();
  const message = useActionData<{ ok?: boolean; message?: string }>();
  const busy = useNavigation().state !== "idle";
  return <UtilityList {...loaded} message={message} busy={busy} />;
}
