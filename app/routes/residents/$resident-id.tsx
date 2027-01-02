import { useState } from "react";
import { Link, redirect, useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert, Badge, Button, Card, ConfirmDialog } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { residentActor, residentErrorResponse } from "../../lib/resident/resident-helpers";
import {
  deleteResidentSafely,
  getResidentActivityLogs,
  getResidentById,
} from "./services/resident-service.server";
import { RESIDENT_STATUS } from "./types/resident-types";

type Args = { request: Request; params: { residentId?: string } };

export async function loader({ request, params }: Args) {
  const auth = await requirePermission(request, "residents.view");
  const actor = residentActor(request, auth);
  const resident = await getResidentById(actor, params.residentId!);
  return {
    resident,
    logs: await getResidentActivityLogs(actor, resident.id),
    canUpdate: auth.permissions.includes("residents.update"),
    canDelete: auth.permissions.includes("residents.delete"),
    canManagePortal: auth.permissions.includes("users.manage"),
  };
}

export async function action({ request, params }: Args) {
  const auth = await requirePermission(request, "residents.delete");
  try {
    await deleteResidentSafely(residentActor(request, auth), params.residentId!);
    return redirect("/penghuni");
  } catch (err) {
    return residentErrorResponse(err);
  }
}

export default function ResidentDetailRoute() {
  const { resident: r, logs, canUpdate, canDelete, canManagePortal } = useLoaderData<typeof loader>();
  const actionData = useActionData<{ message?: string }>();
  const busy = useNavigation().state !== "idle";
  const submit = useSubmit();
  const [confirm, setConfirm] = useState(false);

  const info = [
    ["NIK", r.nik],
    ["Telepon", r.phone],
    ["Email", r.email],
    ["Kamar saat ini", r.currentRoom],
    ["Kontak darurat", r.emergencyName],
    ["Telepon darurat", r.emergencyPhone],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
       
        title={r.fullName}
        description={r.residentCode}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={RESIDENT_STATUS[r.status].tone} dot>{RESIDENT_STATUS[r.status].label}</Badge>
            {canUpdate && <Link to={`/penghuni/${r.id}/edit`}><Button variant="secondary">Edit</Button></Link>}{canManagePortal && <Link to={`/penghuni/${r.id}/portal-access`}><Button variant="secondary">Akses Portal</Button></Link>}
            {canDelete && <Button variant="danger" onClick={() => setConfirm(true)}>Hapus</Button>}
          </div>
        }
      />

      {actionData?.message && <Alert tone="danger" title={actionData.message} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {info.map(([label, value]) => (
          <Card key={label}>
            <p className="text-xs text-stone-500">{label}</p>
            <p className="break-words text-lg font-bold">{value ?? "-"}</p>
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
        title={`Hapus ${r.fullName}?`}
        description="Tindakan ini tidak bisa dibatalkan."
        confirmText="Hapus"
        tone="danger"
        loading={busy}
      />
    </div>
  );
}