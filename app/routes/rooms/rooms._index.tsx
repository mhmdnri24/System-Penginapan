import {
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { requirePermission } from "../../lib/auth.server";
import { roomActor, roomErrorResponse } from "../../lib/room/room-helpers";
import { RoomList } from "./components/room-list";
import { listRooms, setRoomStatus } from "./services/room-service.server";

export async function loader({ request }: { request: Request }) {
  const auth = await requirePermission(request, "rooms.view");
  const url = new URL(request.url);
  const p = url.searchParams;
  const filters = {
    search: p.get("search") ?? "",
    status: p.get("status") ?? "all",
    sortBy: p.get("sortBy") ?? "createdAt",
    sortDir: p.get("sortDir") ?? "desc",
    pageSize: String(
      [8, 16, 32].find((n) => n === Number(p.get("pageSize"))) ?? 8,
    ),
  };

  const result = await listRooms(roomActor(request, auth), {
    ...filters,
    page: p.get("page") ?? 1,
  });
  if (result.page > result.totalPages) {
    p.set("page", String(result.totalPages));
    throw redirect(`/kamar${url.search}`);
  }

  return {
    result,
    filters,
    canCreate: auth.permissions.includes("rooms.create"),
    canUpdate: auth.permissions.includes("rooms.update"),
    canDelete: auth.permissions.includes("rooms.delete"),
  };
}

export async function action({ request }: { request: Request }) {
  const auth = await requirePermission(request, "rooms.delete");
  const form = await request.formData();
  try {
    const status = form.get("nextStatus") === "active" ? "active" : "inactive";
    await setRoomStatus(
      roomActor(request, auth),
      String(form.get("roomId")),
      status,
    );
    return { ok: true, message: "Status kamar berhasil diubah." };
  } catch (err) {
    return roomErrorResponse(err);
  }
}

export default function RoomsIndexRoute() {
  const loaded = useLoaderData<typeof loader>();
  const message = useActionData<{ ok?: boolean; message?: string }>();
  const busy = useNavigation().state !== "idle";
  return <RoomList {...loaded} message={message} busy={busy} />;
}
