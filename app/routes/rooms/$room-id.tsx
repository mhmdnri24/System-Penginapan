import { useState } from "react";
import { Link, redirect, useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert, Badge, Button, Card, ConfirmDialog } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { roomActor, roomErrorResponse } from "../../lib/room/room-helpers";
import { rupiah } from "./components/room-list";
import { deleteRoomSafely, getRoomActivityLogs, getRoomById } from "./services/room-service.server";
import { ROOM_STATUS } from "./types/room-types";

type Args = { request: Request; params: { roomId?: string } };

export async function loader({ request, params }: Args) {
  const auth = await requirePermission(request, "rooms.view");
  const actor = roomActor(request, auth);
  const room = await getRoomById(actor, params.roomId!);
  return {
    room,
    logs: await getRoomActivityLogs(actor, room.id),
    canUpdate: auth.permissions.includes("rooms.update"),
    canDelete: auth.permissions.includes("rooms.delete"),
  };
}

export async function action({ request, params }: Args) {
  const auth = await requirePermission(request, "rooms.delete");
  try {
    await deleteRoomSafely(roomActor(request, auth), params.roomId!);
    return redirect("/kamar");
  } catch (err) {
    return roomErrorResponse(err);
  }
}

export default function RoomDetailRoute() {
  const { room, logs, canUpdate, canDelete } = useLoaderData<typeof loader>();
  const actionData = useActionData<{ message?: string }>();
  const busy = useNavigation().state !== "idle";
  const submit = useSubmit();
  const [confirm, setConfirm] = useState(false);

  const info = [
    ["Properti", room.propertyName],
    ["Gedung / lantai", `${room.buildingName} · ${room.floorLabel}`],
    ["Tipe", room.roomTypeName],
    ["Kapasitas", `${room.capacity} orang`],
    ["Harga bulanan", rupiah(room.monthlyPrice)],
    ["Deposit", rupiah(room.depositAmount)],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={room.name ? `${room.code} · ${room.name}` : room.code}
        description={room.propertyName}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={ROOM_STATUS[room.status].tone} dot>{ROOM_STATUS[room.status].label}</Badge>
            {canUpdate && (
              <Link to={`/kamar/${room.id}/edit`}><Button variant="secondary">Edit</Button></Link>
            )}
            {canDelete && <Button variant="danger" onClick={() => setConfirm(true)}>Hapus</Button>}
          </div>
        }
      />

      {actionData?.message && <Alert tone="danger" title={actionData.message} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {info.map(([label, value]) => (
          <Card key={label}>
            <p className="text-xs text-stone-500">{label}</p>
            <p className="text-lg font-bold">{value}</p>
          </Card>
        ))}
      </div>

      <Card className="space-y-3">
        <h3 className="font-bold text-brand">Riwayat Aktivitas</h3>
        {logs.length === 0 && <p className="text-sm text-stone-500">Belum ada aktivitas.</p>}
        {logs.map((log) => (
          <div key={log.id} className="border-b border-stone-200 pb-2 last:border-b-0">
            <p className="text-sm font-semibold text-stone-800">{log.description ?? log.action}</p>
            <p className="text-xs text-stone-500">
              {log.user?.name ?? "Sistem"} · {new Date(log.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}
            </p>
          </div>
        ))}
      </Card>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => { setConfirm(false); submit(null, { method: "post" }); }}
        title={`Hapus kamar ${room.code}?`}
        description="Tindakan ini tidak bisa dibatalkan."
        confirmText="Hapus"
        tone="danger"
        loading={busy}
      />
    </div>
  );
}