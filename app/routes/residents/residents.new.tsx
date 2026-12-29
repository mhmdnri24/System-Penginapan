import { redirect, useActionData, useNavigation } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { extractResidentFormData, residentActor, residentErrorResponse } from "../../lib/resident/resident-helpers";
import { ResidentForm } from "./components/resident-form";
import { saveResident } from "./services/resident-service.server";

export async function loader({ request }: { request: Request }) {
  await requirePermission(request, "residents.create");
  return null;
}

export async function action({ request }: { request: Request }) {
  const auth = await requirePermission(request, "residents.create");
  try {
    const resident = await saveResident(
      residentActor(request, auth),
      extractResidentFormData(await request.formData()),
    );
    return redirect(`/penghuni/${resident.id}`);
  } catch (err) {
    return residentErrorResponse(err);
  }
}

export default function ResidentsNewRoute() {
  const actionData = useActionData<{ message?: string }>();
  const busy = useNavigation().state !== "idle";

  return (
    <div className="space-y-6">
      <PageHeader title="Tambah Penghuni" description="Daftarkan penghuni baru." />
      {actionData?.message && <Alert tone="danger" title={actionData.message} />}
      <ResidentForm cancelTo="/penghuni" busy={busy} />
    </div>
  );
}