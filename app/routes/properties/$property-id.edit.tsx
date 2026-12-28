import { data, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import type { Route } from "./+types/$property-id.edit";
import { PageHeader } from "../../components/page-header";
import { Alert } from "../../components/ui";
import { PropertyForm } from "./components/property-form";
import { requirePermission } from "../../lib/auth.server";
import { extractPropertyFormData } from "../../lib/property/property-helpers";
import { getPropertyById, updateProperty } from "./services/property-service.server";
import { PropertyDomainError } from "./types/property-types";


export async function loader({ request, params }: Route.LoaderArgs) {
  const auth = await requirePermission(request, "properties.update");
  const property = await getPropertyById(
    { organizationId: auth.organization.id, userId: auth.user.id },
    params.propertyId,
  );
  return data({ property });
}

export async function action({ request, params }: Route.ActionArgs) {
  const auth = await requirePermission(request, "properties.update");
  const formData = await request.formData();

  try {
    await updateProperty(
      {
        organizationId: auth.organization.id,
        userId: auth.user.id,
        ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
        userAgent: request.headers.get("user-agent") ?? undefined,
      },
      params.propertyId,
      extractPropertyFormData(formData),
    );
    return redirect(`/properties/${params.propertyId}`);
  } catch (err) {
    if (err instanceof PropertyDomainError) {
      return data({ ok: false, message: err.message }, { status: err.status });
    }
    return data({ ok: false, message: "Gagal memperbarui properti." }, { status: 400 });
  }
}

export default function PropertyEditRoute() {
  const { property } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit Properti — ${property.code}`}
        description="Perbarui identitas dan status properti dalam organisasi aktif."
      />
      {actionData?.message && <Alert tone="danger" title={actionData.message} />}
      <PropertyForm
        mode="edit"
        defaultValues={property}
        cancelTo={`/properties/${property.id}`}
        busy={busy}
      />
    </div>
  );
}