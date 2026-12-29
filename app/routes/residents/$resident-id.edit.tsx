import { redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { extractResidentFormData, residentActor, residentErrorResponse } from "../../lib/resident/resident-helpers";
import { ResidentForm } from "./components/resident-form";
import { getResidentById, saveResident } from "./services/resident-service.server";

type Args = { request: Request; params: { residentId?: string } };

export async function loader({ request, params }: Args) {
  const auth = await requirePermission(request, "residents.update");
  return { resident: await getResidentById(residentActor(request, auth), params.residentId!) };
}

export async function action({ request, params }: Args) {
  const auth = await requirePermission(request, "residents.update");
  try {
    await saveResident(
      residentActor(request, auth),
      extractResidentFormData(await request.formData()),
      params.residentId!,
    );
    return redirect(`/penghuni/${params.residentId}`);
  } catch (err) {
    return residentErrorResponse(err);
  }
}

export default function ResidentEditRoute() {
  const { resident } = useLoaderData<typeof loader>();
  const actionData = useActionData<{ message?: string }>();
  const busy = useNavigation().state !== "idle";

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${resident.fullName}`} description="Perbarui data penghuni." />
      {actionData?.message && <Alert tone="danger" title={actionData.message} />}
      <ResidentForm key={resident.id} defaultValues={resident}
        cancelTo={`/penghuni/${resident.id}`} busy={busy} />
    </div>
  );
}