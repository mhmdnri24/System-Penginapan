import { data, redirect, useActionData, useNavigation } from "react-router";
 
import { PageHeader } from "../../components/page-header";
import { Alert } from "../../components/ui";
import { PropertyForm } from "./components/property-form";
import { PropertySettingsForm } from "./components/property-settings-form";
import { requirePermission } from "../../lib/auth.server";
import {
  extractPropertyFormData,
  extractPropertySettingsFormData,
} from "../../lib/property/property-helpers";
import { createPropertyWithSettings } from "./services/property-service.server";
import { PropertyDomainError } from "./types/property-types";


type RouteArgs = {
  request: Request;
};


export async function loader({ request }: RouteArgs) {
  await requirePermission(request, "properties.create");
  return data({ ok: true });
}

export async function action({ request }: RouteArgs) {
  const auth = await requirePermission(request, "properties.create");
  const formData = await request.formData();

  try {
    const property = await createPropertyWithSettings(
      {
        organizationId: auth.organization.id,
        userId: auth.user.id,
        ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
        userAgent: request.headers.get("user-agent") ?? undefined,
      },
      extractPropertyFormData(formData),
      extractPropertySettingsFormData(formData),
    );
    return redirect(`/properties/${property.id}`);
  } catch (err) {
    console.log(err)
    if (err instanceof PropertyDomainError) {
      return data({ ok: false, message: err.message }, { status: err.status });
    }
    return data({ ok: false, message: "Gagal membuat properti. Periksa input Anda." }, { status: 400 });
  }
}

export default function PropertiesNewRoute() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";

  const defaultSettings = {
    timezone: "Asia/Jakarta",
    gracePeriodDays: 3,
    autoSuspendAccess: false,
    invoiceGenerationDay: 1,
    defaultDueDay: 5,
    billingAnchorDay: 28,
    invoiceGenerationOffsetDays: 3,
    defaultDueOffsetDays: 0,
    prorataMethod: "actual_calendar_days",
    shortStayPricingMode: "combined",
    minimumChargeDays: 5,
    shortStayMarkupPercent: "50.00",
    shortStayMaxDays: 7,
    roundingMode: "HALF_UP",
    lateFeeType: "fixed",
    lateFeeValue: "0",
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tambah Properti"
        description="Buat properti baru beserta konfigurasi operasional awal secara atomik."
      />
      {actionData?.message && (
        <Alert tone="danger" title={actionData.message} />
      )}
      <div className="space-y-6">
        <PropertyForm mode="create" cancelTo="/properti" busy={busy} />
        <PropertySettingsForm values={defaultSettings} embedded busy={busy} />
      </div>
    </div>
  );
}