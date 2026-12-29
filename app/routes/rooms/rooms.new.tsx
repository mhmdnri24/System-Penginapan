import { redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { extractRoomFormData, roomActor, roomErrorResponse } from "../../lib/room/room-helpers";
import { RoomForm } from "./components/room-form";
import { getRoomFormOptions, saveRoom } from "./services/room-service.server";

export async function loader({ request }: { request: Request }) {
  const auth = await requirePermission(request, "rooms.create");
  return { options: await getRoomFormOptions(roomActor(request, auth)) };
}

export async function action({ request }: { request: Request }) {
  const auth = await requirePermission(request, "rooms.create");
  try {
    const room = await saveRoom(roomActor(request, auth), extractRoomFormData(await request.formData()));
    return redirect(`/kamar/${room.id}`);
  } catch (err) {
    return roomErrorResponse(err);
  }
}

export default function RoomsNewRoute() {
  const { options } = useLoaderData<typeof loader>();
  const actionData = useActionData<{ message?: string }>();
  const busy = useNavigation().state !== "idle";

  return (
    <div className="space-y-6">
      <PageHeader title="Tambah Kamar" description="Buat kamar baru pada lantai properti." />
      {actionData?.message && <Alert tone="danger" title={actionData.message} />}
      <RoomForm options={options} cancelTo="/kamar" busy={busy} />
    </div>
  );
}