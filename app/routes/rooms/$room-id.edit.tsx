import { redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { extractRoomFormData, roomActor, roomErrorResponse } from "../../lib/room/room-helpers";
import { RoomForm } from "./components/room-form";
import { getRoomById, getRoomFormOptions, saveRoom } from "./services/room-service.server";

type Args = { request: Request; params: { roomId?: string } };

export async function loader({ request, params }: Args) {
  const actor = roomActor(request, await requirePermission(request, "rooms.update"));
  const [room, options] = await Promise.all([getRoomById(actor, params.roomId!), getRoomFormOptions(actor)]);
  return { room, options };
}

export async function action({ request, params }: Args) {
  const auth = await requirePermission(request, "rooms.update");
  try {
    await saveRoom(roomActor(request, auth), extractRoomFormData(await request.formData()), params.roomId!);
    return redirect(`/kamar/${params.roomId}`);
  } catch (err) {
    return roomErrorResponse(err);
  }
}

export default function RoomEditRoute() {
  const { room, options } = useLoaderData<typeof loader>();
  const actionData = useActionData<{ message?: string }>();
  const busy = useNavigation().state !== "idle";

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit Kamar ${room.code}`} description="Perbarui data dan status kamar." />
      {actionData?.message && <Alert tone="danger" title={actionData.message} />}
      <RoomForm key={room.id} options={options} defaultValues={room} cancelTo={`/kamar/${room.id}`} busy={busy} />
    </div>
  );
}