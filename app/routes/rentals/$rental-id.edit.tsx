import { redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { getRentalById, getRentalFormOptions, saveRental } from "./services/rental-service.server";
import { rentalActor, rentalErrorResponse } from "./rental-helpers";
import { RentalForm } from "./components/rental-form";

export async function loader({ request, params }: { request: Request; params: { rentalId?: string } }) {
  const auth = await requirePermission(request, "rentals.update");
  const actor = rentalActor(request, auth);
  const [rental, options] = await Promise.all([getRentalById(actor, params.rentalId!), getRentalFormOptions(actor)]);
  if (rental.status !== "draft") throw new Response("Hanya draft yang dapat diedit.", { status: 409 });
  return { rental, options };
}
export async function action({ request, params }: { request: Request; params: { rentalId?: string } }) {
  const auth = await requirePermission(request, "rentals.update");
  try {
    await saveRental(rentalActor(request, auth), Object.fromEntries(await request.formData()), params.rentalId);
    return redirect(`/reservasi/${params.rentalId}`);
  } catch (error) { return rentalErrorResponse(error); }
}
export default function RentalEditRoute() {
  const { rental, options } = useLoaderData<typeof loader>();
  const result = useActionData<{ message?: string }>();
  const busy = useNavigation().state !== "idle";
  return <div className="space-y-6"><PageHeader title={`Edit ${rental.rentalCode}`} description="Perubahan hanya tersedia selama kontrak masih berstatus draft." />
    {result?.message && <Alert tone="danger" title={result.message} />}
    <RentalForm options={options} value={rental} busy={busy} cancelTo={`/reservasi/${rental.id}`} />
  </div>;
}
