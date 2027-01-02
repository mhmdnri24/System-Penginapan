import { redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { getRentalFormOptions, saveRental } from "./services/rental-service.server";
import { rentalActor, rentalErrorResponse } from "./rental-helpers";
import { RentalForm } from "./components/rental-form";

export async function loader({ request }: { request: Request }) {
  const auth = await requirePermission(request, "rentals.create");
  return { options: await getRentalFormOptions(rentalActor(request, auth)) };
}
export async function action({ request }: { request: Request }) {
  const auth = await requirePermission(request, "rentals.create");
  try {
    const rental = await saveRental(rentalActor(request, auth), Object.fromEntries(await request.formData()));
    return redirect(`/reservasi/${rental.id}`);
  } catch (error) { return rentalErrorResponse(error); }
}
export default function RentalNewRoute() {
  const { options } = useLoaderData<typeof loader>();
  const result = useActionData<{ message?: string }>();
  const busy = useNavigation().state !== "idle";
  return <div className="space-y-6"><PageHeader title="Tambah Sewa" description="Buat kontrak baru sebagai draft. Invoice belum diterbitkan sampai sewa diaktifkan." />
    {result?.message && <Alert tone="danger" title={result.message} />}
    <RentalForm options={options} busy={busy} cancelTo="/reservasi" />
  </div>;
}
