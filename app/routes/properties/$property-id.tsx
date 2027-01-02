import { useState } from "react";
import { data, Form, Link, useActionData, useLoaderData, useNavigation } from "react-router";
 
import { PageHeader } from "../../components/page-header";
import { Alert, Badge, Button, Card } from "../../components/ui";
import { PropertySettingsForm } from "./components/property-settings-form";
import { requirePermission } from "../../lib/auth.server";
import { extractPropertySettingsFormData } from "../../lib/property/property-helpers";
import {
  getPropertyActivityLogs,
  getPropertyById,
  setPropertyStatus,
} from "./services/property-service.server";
import { updatePropertySettings } from "./services/property-settings-service.server";
import { PropertyDomainError } from "./types/property-types";

type RouteArgs = {
  request: Request;
  params: {
    propertyId: string;
  };
};


const TABS = [
  "Overview",
  "Settings",
  "Buildings",
  "Room Types",
  "Rooms",
  "Rentals",
  "Billing",
  "Activity History",
] as const;

export async function loader({ request, params }: RouteArgs) {
  const auth = await requirePermission(request, "properties.view");
  const actor = {
    organizationId: auth.organization.id,
    userId: auth.user.id,
    ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
    userAgent: request.headers.get("user-agent") ?? undefined,
  };

  const [property, logs] = await Promise.all([
    getPropertyById(actor, params.propertyId),
    getPropertyActivityLogs(actor, params.propertyId),
  ]);

  return data({
    property,
    logs,
    canUpdate: auth.permissions.includes("properties.update"),
    canDelete: auth.permissions.includes("properties.delete"),
  });
}

export async function action({ request, params }: RouteArgs) {
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");
  if (intent !== "update-settings" && intent !== "toggle-status") {
    return data({ ok: false, message: "Aksi tidak dikenal." }, { status: 400 });
  }
  const auth = await requirePermission(
    request,
    intent === "toggle-status" ? "properties.delete" : "properties.update",
  );
  const actor = {
    organizationId: auth.organization.id,
    userId: auth.user.id,
    ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
    userAgent: request.headers.get("user-agent") ?? undefined,
  };

  try {
    if (intent === "update-settings") {
      await updatePropertySettings(actor, params.propertyId, extractPropertySettingsFormData(formData));
      return data({ ok: true, message: "Pengaturan properti berhasil diperbarui." });
    }
    if (intent === "toggle-status") {
      const nextStatus = formData.get("nextStatus") === "active" ? "active" : "inactive";
      await setPropertyStatus(actor, params.propertyId, nextStatus);
      return data({
        ok: true,
        message:
          nextStatus === "active"
            ? "Properti berhasil diaktifkan."
            : "Properti berhasil dinonaktifkan.",
      });
    }
    return data({ ok: false, message: "Aksi tidak dikenal." }, { status: 400 });
  } catch (err) {
    if (err instanceof PropertyDomainError) {
      return data({ ok: false, message: err.message }, { status: err.status });
    }
    return data({ ok: false, message: "Operasi gagal diproses." }, { status: 500 });
  }
}

export default function PropertyDetailRoute() {
  const { property, logs, canUpdate, canDelete } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>("Overview");

  const settingsValues = {
    timezone: property.settings?.timezone ?? "Asia/Jakarta",
    gracePeriodDays: property.settings?.gracePeriodDays ?? 3,
    autoSuspendAccess: property.settings?.autoSuspendAccess ?? false,
    invoiceGenerationDay: property.settings?.invoiceGenerationDay ?? 1,
    defaultDueDay: property.settings?.defaultDueDay ?? 5,
    billingAnchorDay: property.settings?.billingAnchorDay ?? 28,
    invoiceGenerationOffsetDays: property.settings?.invoiceGenerationOffsetDays ?? 3,
    defaultDueOffsetDays: property.settings?.defaultDueOffsetDays ?? 0,
    prorataMethod: property.settings?.prorataMethod ?? "actual_calendar_days",
    shortStayPricingMode: property.settings?.shortStayPricingMode ?? "combined",
    minimumChargeDays: property.settings?.minimumChargeDays ?? 5,
    shortStayMarkupPercent: String(property.settings?.shortStayMarkupPercent ?? "50.00"),
    shortStayMaxDays: property.settings?.shortStayMaxDays ?? 7,
    roundingMode: property.settings?.roundingMode ?? "HALF_UP",
    lateFeeType: property.settings?.lateFeeType ?? "fixed",
    lateFeeValue: String(property.settings?.lateFeeValue ?? "0"),
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${property.code} — ${property.name}`}
        description={property.address ?? "Alamat belum diisi"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={property.status === "active" ? "mint" : "blush"} dot>
              {property.status}
            </Badge>
            {canUpdate && (
              <Link to={`/properties/${property.id}/edit`}>
                <Button variant="secondary">Edit</Button>
              </Link>
            )}
            {canDelete && (
              <Form method="post">
                <input type="hidden" name="intent" value="toggle-status" />
                <input
                  type="hidden"
                  name="nextStatus"
                  value={property.status === "active" ? "inactive" : "active"}
                />
                <Button
                  type="submit"
                  variant={property.status === "active" ? "danger" : "secondary"}
                  disabled={busy}
                >
                  {property.status === "active" ? "Deactivate" : "Reactivate"}
                </Button>
              </Form>
            )}
          </div>
        }
      />

      {actionData?.message && (
        <Alert tone={actionData.ok ? "success" : "danger"} title={actionData.message} />
      )}

      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <Button
            key={tab}
            size="sm"
            variant={activeTab === tab ? "primary" : "secondary"}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </Button>
        ))}
      </div>

      {activeTab === "Overview" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card><p className="text-xs text-stone-500">Buildings</p><p className="text-xl font-bold">{property._count.buildings}</p></Card>
          <Card><p className="text-xs text-stone-500">Room Types</p><p className="text-xl font-bold">{property._count.roomTypes}</p></Card>
          <Card><p className="text-xs text-stone-500">Rentals</p><p className="text-xl font-bold">{property._count.rentals}</p></Card>
          <Card><p className="text-xs text-stone-500">Billing Periods</p><p className="text-xl font-bold">{property._count.billingPeriods}</p></Card>
          <Card><p className="text-xs text-stone-500">Automation Rules</p><p className="text-xl font-bold">{property._count.automationRules}</p></Card>
        </div>
      )}

      {activeTab === "Settings" && (
        <PropertySettingsForm values={settingsValues} busy={busy || !canUpdate} />
      )}

      {activeTab !== "Overview" && activeTab !== "Settings" && activeTab !== "Activity History" && (
        <Card>
          <p className="font-semibold text-stone-800">{activeTab}</p>
          <p className="mt-1 text-sm text-stone-500">
            Modul {activeTab} berada di luar scope pekerjaan saat ini. Ringkasan data terkait akan dikelola pada modul masing-masing.
          </p>
        </Card>
      )}

      {activeTab === "Activity History" && (
        <Card className="space-y-3">
          <h3 className="font-bold text-brand">Riwayat Aktivitas</h3>
          {logs.length === 0 ? (
            <p className="text-sm text-stone-500">Belum ada aktivitas tercatat.</p>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="border-b border-stone-200 pb-2 last:border-b-0">
                <p className="text-sm font-semibold text-stone-800">{log.description ?? log.action}</p>
                <p className="text-xs text-stone-500">
                  {log.user?.name ?? "Sistem"} • {new Date(log.createdAt).toLocaleString("id-ID")}
                </p>
              </div>
            ))
          )}
        </Card>
      )}
    </div>
  );
}