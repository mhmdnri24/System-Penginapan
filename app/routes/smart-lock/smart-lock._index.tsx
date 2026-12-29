import { Form, Link, data, useActionData, useLoaderData, useNavigation } from "react-router";
import { Activity, Battery, CheckCircle2, CircleAlert, Cloud, DoorClosed, KeyRound, LockKeyhole, RefreshCw, Router, ShieldCheck, Wifi, type LucideIcon } from "lucide-react";
import { requirePermission } from "../../lib/auth.server";
import {
  assignLockToRoom,
  connectTTLockAccount,
  getSmartLockDashboard,
  issueResidentPin,
  revokeLockCredential,
  SmartLockDomainError,
  syncTTLockAccount,
  unassignLockFromRoom,
} from "../../modules/smart-lock/services/smart-lock-service.server";

function actor(request: Request, auth: Awaited<ReturnType<typeof requirePermission>>) {
  return {
    organizationId: auth.organization.id,
    userId: auth.user.id,
    ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
    userAgent: request.headers.get("user-agent") ?? undefined,
  };
}

export async function loader({ request }: { request: Request }) {
  const auth = await requirePermission(request, "smart_lock.view");
  const dashboard = await getSmartLockDashboard(actor(request, auth));
  const tab = new URL(request.url).searchParams.get("tab") ?? "overview";
  return {
    dashboard,
    tab: ["overview", "devices", "access", "gateways", "activity"].includes(tab) ? tab : "overview",
    canManage: auth.permissions.includes("smart_lock.manage"),
  };
}

export async function action({ request }: { request: Request }) {
  const auth = await requirePermission(request, "smart_lock.manage");
  const form = await request.formData();
  const value = (key: string) => String(form.get(key) ?? "").trim();
  const ctx = actor(request, auth);

  try {
    const intent = value("intent");
    if (intent === "connect-account") {
      const result = await connectTTLockAccount(ctx, {
        accountName: value("accountName"),
        username: value("username"),
        password: String(form.get("password") ?? ""),
      });
      return data({ ok: true, message: `Akun TTLock ${result.accountName} berhasil dihubungkan.` });
    }
    if (intent === "sync-account") {
      const result = await syncTTLockAccount(ctx, value("accountId"));
      return data({ ok: true, message: `Sinkronisasi selesai: ${result.lockCount} perangkat dan ${result.gatewayCount} gateway.` });
    }
    if (intent === "issue-pin") {
      const result = await issueResidentPin(ctx, {
        lockDeviceId: value("lockDeviceId"),
        rentalResidentId: value("rentalResidentId"),
        credentialName: value("credentialName"),
        validFrom: value("validFrom"),
        validUntil: value("validUntil"),
      });
      return data({
        ok: true,
        message: "PIN berhasil dibuat dan dikirim ke lock. Salin PIN sekarang; kode tidak ditampilkan kembali.",
        pin: result.pin,
      });
    }
    if (intent === "revoke-pin") {
      await revokeLockCredential(ctx, value("credentialId"));
      return data({ ok: true, message: "PIN berhasil dicabut dari perangkat." });
    }
    if (intent === "assign-room") {
      await assignLockToRoom(ctx, value("lockDeviceId"), value("roomId"));
      return data({ ok: true, message: "Perangkat berhasil dihubungkan ke kamar." });
    }
    if (intent === "unassign-room") {
      await unassignLockFromRoom(ctx, value("assignmentId"));
      return data({ ok: true, message: "Pengaitan perangkat ke kamar berhasil dilepas." });
    }
    return data({ ok: false, message: "Aksi tidak dikenal." }, { status: 400 });
  } catch (error) {
    console.error("[smart-lock.action]", error);
    if (error instanceof SmartLockDomainError) {
      return data({ ok: false, message: error.message }, { status: error.status });
    }
    console.error("[smart-lock.action]", error);
    return data({ ok: false, message: "Operasi Smart Lock gagal diproses." }, { status: 500 });
  }
}

type LoaderData = Awaited<ReturnType<typeof loader>>;
type Dashboard = LoaderData["dashboard"];

const tabs = [
  { id: "overview", label: "Ringkasan", icon: Activity },
  { id: "devices", label: "Perangkat", icon: LockKeyhole },
  { id: "access", label: "Akses & PIN", icon: KeyRound },
  { id: "gateways", label: "Gateway", icon: Router },
  { id: "activity", label: "Aktivitas", icon: ShieldCheck },
] as const;

function StatusPill({ value }: { value: string }) {
  const styles: Record<string, string> = {
    online: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    active: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    offline: "bg-slate-100 text-slate-600 ring-slate-500/20",
    unknown: "bg-amber-50 text-amber-700 ring-amber-600/20",
    inactive: "bg-slate-100 text-slate-500 ring-slate-500/20",
    maintenance: "bg-amber-50 text-amber-700 ring-amber-600/20",
    revoked: "bg-slate-100 text-slate-600 ring-slate-500/20",
    expired: "bg-slate-100 text-slate-600 ring-slate-500/20",
    failed: "bg-rose-50 text-rose-700 ring-rose-600/20",
    pending: "bg-amber-50 text-amber-700 ring-amber-600/20",
    suspended: "bg-amber-50 text-amber-700 ring-amber-600/20",
    queued: "bg-sky-50 text-sky-700 ring-sky-600/20",
    processing: "bg-sky-50 text-sky-700 ring-sky-600/20",
    accepted: "bg-sky-50 text-sky-700 ring-sky-600/20",
    success: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${styles[value] ?? styles.unknown}`}>{value}</span>;
}

function Stat({ label, value, hint, icon: Icon }: { label: string; value: number; hint: string; icon: LucideIcon }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
          <p className="mt-1 text-xs text-slate-500">{hint}</p>
        </div>
        <span className="rounded-xl bg-indigo-50 p-3 text-indigo-600"><Icon size={21} /></span>
      </div>
    </div>
  );
}

function AccountPanel({ dashboard, canManage, busy }: { dashboard: Dashboard; canManage: boolean; busy: boolean }) {
  const account = dashboard.accounts[0];
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-slate-900 p-2 text-white"><Cloud size={18} /></span>
            <h2 className="font-semibold text-slate-900">Koneksi TTLock Cloud</h2>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            Akun TTLock yang sudah terdaftar di aplikasi TTLock digunakan untuk mengakses perangkat dan gateway milik organisasi ini.
          </p>
        </div>
        {account ? <StatusPill value={account.status} /> : <StatusPill value="inactive" />}
      </div>

      {!dashboard.configured && (
        <div className="mt-4 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <CircleAlert className="mt-0.5 shrink-0" size={18} />
          <p>Konfigurasi server TTLock belum lengkap. Atur TTLOCK_CLIENT_ID, TTLOCK_CLIENT_SECRET, TTLOCK_API_BASE_URL, dan TTLOCK_TOKEN_ENCRYPTION_KEY pada environment server.</p>
        </div>
      )}

      {account ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-50 p-4">
          <div>
            <p className="font-semibold text-slate-900">{account.accountName}</p>
            <p className="mt-1 text-xs text-slate-500">TTLock UID: {account.externalUserId ?? "—"} · {account.counts.devices} lock · {account.counts.gateways} gateway</p>
            <p className="mt-1 text-xs text-slate-500">Token berakhir: {account.tokenExpiresAt ? new Date(account.tokenExpiresAt).toLocaleString("id-ID") : "Belum tersedia"}</p>
          </div>
          {canManage && (
            <Form method="post">
              <input type="hidden" name="intent" value="sync-account" />
              <input type="hidden" name="accountId" value={account.id} />
              <button disabled={busy || !dashboard.configured} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50">
                <RefreshCw size={16} className={busy ? "animate-spin" : ""} /> Sinkronkan sekarang
              </button>
            </Form>
          )}
        </div>
      ) : canManage ? (
        <Form method="post" className="mt-5 grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
          <input type="hidden" name="intent" value="connect-account" />
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Nama koneksi
            <input name="accountName" required placeholder="Contoh: Akun TTLock Properti Utama" className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Username akun aplikasi TTLock
            <input name="username" required autoComplete="username" placeholder="Email atau nomor akun TTLock" className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-slate-700 sm:col-span-2">
            Password akun aplikasi TTLock
            <input name="password" type="password" required autoComplete="new-password" className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" />
            <span className="text-xs font-normal text-slate-500">Password hanya digunakan untuk autentikasi. Aplikasi tidak menyimpan password ini; token akses disimpan dalam bentuk terenkripsi.</span>
          </label>
          <div className="sm:col-span-2">
            <button disabled={busy || !dashboard.configured} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
              Hubungkan akun TTLock
            </button>
          </div>
        </Form>
      ) : (
        <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Belum ada akun TTLock yang dihubungkan.</p>
      )}
    </section>
  );
}

function DeviceList({ dashboard, canManage, busy }: { dashboard: Dashboard; canManage: boolean; busy: boolean }) {
  if (dashboard.devices.length === 0) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center"><LockKeyhole className="mx-auto text-slate-300" size={34} /><h3 className="mt-3 font-semibold text-slate-800">Belum ada perangkat</h3><p className="mt-1 text-sm text-slate-500">Hubungkan akun TTLock lalu jalankan sinkronisasi perangkat.</p></div>;
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[850px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Perangkat</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Baterai</th><th className="px-5 py-3">Gateway terhubung</th><th className="px-5 py-3">Lokasi kamar</th><th className="px-5 py-3">Pengaitan</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {dashboard.devices.map((device) => (
              <tr key={device.id} className="align-top hover:bg-slate-50/70">
                <td className="px-5 py-4"><p className="font-semibold text-slate-900">{device.lockName}</p><p className="mt-1 text-xs text-slate-500">ID {device.externalLockId}</p><p className="mt-1 text-xs text-slate-400">{device.modelNumber ?? "Model belum diketahui"}</p></td>
                <td className="px-5 py-4"><StatusPill value={device.onlineStatus} /><p className="mt-1 text-xs text-slate-500 capitalize">{device.status}</p></td>
                <td className="px-5 py-4"><span className="inline-flex items-center gap-1.5 text-slate-700"><Battery size={15} />{device.batteryLevel == null ? "—" : `${device.batteryLevel}%`}</span></td>
                <td className="px-5 py-4">{device.gateways.length ? device.gateways.map((gateway, i) => <div key={i} className="mb-1"><p className="font-medium text-slate-700">{gateway.name ?? gateway.mac ?? "Gateway"}</p><p className="text-xs text-slate-500">RSSI {gateway.rssi ?? "—"} dBm · {gateway.onlineStatus}</p></div>) : <span className="text-xs text-slate-400">Belum terdeteksi</span>}</td>
                <td className="px-5 py-4">{device.rooms.length ? device.rooms.map((room) => <p key={room.assignmentId} className="text-slate-700">{room.roomCode} <span className="text-xs text-slate-400">· {room.propertyName}</span></p>) : <span className="text-xs text-amber-700">Belum dipetakan</span>}</td>
                <td className="px-5 py-4">
                  {canManage && device.rooms.length === 0 && dashboard.rooms.length > 0 ? (
                    <Form method="post" className="flex min-w-48 flex-col gap-2">
                      <input type="hidden" name="intent" value="assign-room" /><input type="hidden" name="lockDeviceId" value={device.id} />
                      <select name="roomId" required defaultValue="" className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"><option value="" disabled>Pilih kamar</option>{dashboard.rooms.map((room) => <option key={room.id} value={room.id}>{room.label}</option>)}</select>
                      <button disabled={busy} className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50">Hubungkan ke kamar</button>
                    </Form>
                  ) : device.rooms.length > 0 && canManage ? (
                    device.rooms.map((room) => <Form key={room.assignmentId} method="post" className="mb-2"><input type="hidden" name="intent" value="unassign-room" /><input type="hidden" name="assignmentId" value={room.assignmentId} /><button disabled={busy} className="text-xs font-semibold text-rose-600 hover:text-rose-700">Lepas {room.roomCode}</button></Form>)
                  ) : <span className="text-xs text-slate-400">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AccessPanel({ dashboard, canManage, busy }: { dashboard: Dashboard; canManage: boolean; busy: boolean }) {
  const pinReadyDevices = dashboard.devices.filter((device) => device.gateways.some((gateway) => gateway.onlineStatus === "online"));
  return (
    <div className="space-y-5">
      {canManage && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-indigo-50 p-3 text-indigo-600"><KeyRound size={21} /></span>
            <div><h2 className="font-semibold text-slate-900">Terbitkan PIN penghuni</h2><p className="mt-1 text-sm text-slate-500">PIN custom 6 digit dengan masa berlaku yang dibatasi oleh periode sewa aktif. Lock harus terhubung ke gateway online.</p></div>
          </div>
          {pinReadyDevices.length === 0 || dashboard.activeRentalResidents.length === 0 ? (
            <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Diperlukan lock yang terhubung ke gateway online dan penghuni dengan sewa aktif sebelum PIN dapat diterbitkan.</p>
          ) : (
            <Form method="post" className="mt-5 grid gap-4 md:grid-cols-2">
              <input type="hidden" name="intent" value="issue-pin" />
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">Perangkat lock
                <select name="lockDeviceId" required defaultValue="" className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"><option value="" disabled>Pilih perangkat</option>{pinReadyDevices.map((device) => <option key={device.id} value={device.id}>{device.lockName}{device.rooms[0] ? ` · ${device.rooms[0].roomCode}` : " · Belum dipetakan"}</option>)}</select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">Penghuni / sewa aktif
                <select name="rentalResidentId" required defaultValue="" className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"><option value="" disabled>Pilih penghuni</option>{dashboard.activeRentalResidents.map((resident) => <option key={resident.id} value={resident.id}>{resident.residentName} · {resident.rentalCode} · {resident.roomCode}</option>)}</select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">Nama credential (opsional)
                <input name="credentialName" placeholder="Contoh: PIN Budi - Kamar 101" className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-indigo-500" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">Berlaku mulai
                <input name="validFrom" type="datetime-local" required className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-indigo-500" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">Berlaku sampai
                <input name="validUntil" type="datetime-local" required className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-indigo-500" />
              </label>
              <div className="flex items-end"><button disabled={busy} className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">Terbitkan PIN ke lock</button></div>
            </Form>
          )}
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-900">Daftar akses penghuni</h2><p className="mt-1 text-xs text-slate-500">Riwayat akses tetap disimpan meskipun masa sewa telah berakhir.</p></div>
        {dashboard.accessGrants.length ? <div className="divide-y divide-slate-100">
          {dashboard.accessGrants.map((grant) => <div key={grant.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="min-w-0"><p className="font-semibold text-slate-800">{grant.residentName}</p><p className="mt-1 text-xs text-slate-500">{grant.rentalCode} · {grant.lockName} · {grant.residentCode}</p><p className="mt-1 text-xs text-slate-400">{new Date(grant.validFrom).toLocaleString("id-ID")} — {grant.validUntil ? new Date(grant.validUntil).toLocaleString("id-ID") : "Tanpa batas"}</p>{grant.credential && <p className="mt-1 text-xs text-slate-500">{grant.credential.credentialName ?? "PIN"} · dibuat {new Date(grant.credential.createdAt).toLocaleString("id-ID")}</p>}</div>
            <div className="flex items-center gap-3"><StatusPill value={grant.status} />{grant.credential && <StatusPill value={grant.credential.status} />}{canManage && grant.credential?.status === "active" && <Form method="post"><input type="hidden" name="intent" value="revoke-pin" /><input type="hidden" name="credentialId" value={grant.credential.id} /><button disabled={busy} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50">Cabut PIN</button></Form>}</div>
          </div>)}
        </div> : <p className="px-5 py-12 text-center text-sm text-slate-400">Belum ada akses penghuni yang diterbitkan.</p>}
      </section>
    </div>
  );
}

function GatewayList({ dashboard }: { dashboard: Dashboard }) {
  if (!dashboard.gateways.length) return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center"><Router className="mx-auto text-slate-300" size={34} /><h3 className="mt-3 font-semibold text-slate-800">Belum ada gateway</h3><p className="mt-1 text-sm text-slate-500">Gateway akan muncul setelah akun TTLock disinkronkan.</p></div>;
  return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{dashboard.gateways.map((gateway) => <article key={gateway.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-3"><span className="rounded-xl bg-indigo-50 p-3 text-indigo-600"><Router size={22} /></span><StatusPill value={gateway.onlineStatus} /></div><h3 className="mt-4 font-semibold text-slate-900">{gateway.gatewayName || "Gateway TTLock"}</h3><p className="mt-1 text-sm text-slate-500">{gateway.gatewayMac || "MAC belum tersedia"}</p><div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Tipe gateway</p><p className="mt-1 text-sm font-semibold text-slate-800">{gateway.gatewayVersion === "2" ? "G2" : gateway.gatewayVersion ? `Versi ${gateway.gatewayVersion}` : "—"}</p></div><div><p className="text-xs text-slate-500">Perangkat terhubung</p><p className="mt-1 text-sm font-semibold text-slate-800">{gateway.connectedDeviceCount}</p></div></div><p className="mt-3 text-xs text-slate-400">Sinkronisasi: {gateway.lastSyncedAt ? new Date(gateway.lastSyncedAt).toLocaleString("id-ID") : "Belum pernah"}</p></article>)}</div>;
}

function ActivityList({ dashboard }: { dashboard: Dashboard }) {
  return <div className="grid gap-5 xl:grid-cols-2">
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-slate-900">Aktivitas kunci</h2><div className="mt-4 divide-y divide-slate-100">{dashboard.recentEvents.length ? dashboard.recentEvents.map((event) => <div key={event.id} className="flex items-start justify-between gap-3 py-3"><div><p className="text-sm font-medium text-slate-800">{event.lockName}</p><p className="mt-1 text-xs text-slate-500">Event {event.eventType} · {event.direction ?? "arah tidak diketahui"}</p><p className="mt-1 text-xs text-slate-400">{new Date(event.eventAt).toLocaleString("id-ID")}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${event.isAuthorized === true ? "bg-emerald-50 text-emerald-700" : event.isAuthorized === false ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}>{event.isAuthorized === true ? "Diizinkan" : event.isAuthorized === false ? "Ditolak" : "Tidak diketahui"}</span></div>) : <p className="py-8 text-center text-sm text-slate-400">Belum ada aktivitas yang diterima.</p>}</div></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-slate-900">Perintah perangkat</h2><div className="mt-4 divide-y divide-slate-100">{dashboard.recentCommands.length ? dashboard.recentCommands.map((command) => <div key={command.id} className="flex items-start justify-between gap-3 py-3"><div><p className="text-sm font-medium text-slate-800">{command.lockName}</p><p className="mt-1 text-xs text-slate-500">{command.commandType} · {new Date(command.requestedAt).toLocaleString("id-ID")}</p>{command.errorMessage && <p className="mt-1 text-xs text-rose-600">{command.errorMessage}</p>}</div><StatusPill value={command.status} /></div>) : <p className="py-8 text-center text-sm text-slate-400">Belum ada perintah perangkat.</p>}</div></section>
  </div>;
}

export default function SmartLockIndexRoute() {
  const { dashboard, tab, canManage } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>() as { ok?: boolean; message?: string; pin?: string } | undefined;
  const busy = useNavigation().state !== "idle";
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><div className="flex items-center gap-2 text-sm font-medium text-indigo-600"><LockKeyhole size={16} /> Manajemen akses digital</div><h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Smart Lock Management</h1><p className="mt-1 text-sm text-slate-500">Kelola koneksi TTLock, gateway G2, perangkat kunci, dan pemetaan kamar.</p></div>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600"><span className={`h-2 w-2 rounded-full ${dashboard.configured ? "bg-emerald-500" : "bg-amber-500"}`} />{dashboard.configured ? "Integrasi siap dikonfigurasi" : "Konfigurasi server belum lengkap"}</div>
      </div>

      {result?.message && <div className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${result.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>{result.ok ? <CheckCircle2 size={18} /> : <CircleAlert size={18} />}<p>{result.message}</p></div>}
      {result?.pin && <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5"><p className="text-sm font-semibold text-emerald-800">PIN berhasil diterbitkan — salin sekarang</p><p className="mt-2 font-mono text-3xl font-bold tracking-[0.35em] text-emerald-950">{result.pin}</p><p className="mt-2 text-xs text-emerald-800">Demi keamanan, PIN hanya ditampilkan pada hasil penerbitan ini dan disimpan terenkripsi untuk proses pencabutan.</p></section>}

      <AccountPanel dashboard={dashboard} canManage={canManage} busy={busy} />

      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map(({ id, label, icon: Icon }) => <Link key={id} to={id === "overview" ? "/smart-lock" : `/smart-lock?tab=${id}`} className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${tab === id ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}><Icon size={16} />{label}</Link>)}
      </nav>

      {tab === "overview" && <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Total perangkat" value={dashboard.statistics.devices} hint="Lock terdaftar di TTLock" icon={LockKeyhole} />
          <Stat label="Perangkat online" value={dashboard.statistics.onlineDevices} hint="Status terakhir dari cloud" icon={Wifi} />
          <Stat label="Gateway" value={dashboard.statistics.gateways} hint={`${dashboard.statistics.onlineGateways} gateway online`} icon={Router} />
          <Stat label="Belum dipetakan" value={dashboard.statistics.unassignedDevices} hint="Perangkat belum dikaitkan ke kamar" icon={DoorClosed} />
        </div>
        <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><h2 className="font-semibold text-slate-900">Perangkat terbaru</h2><Link to="/smart-lock?tab=devices" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">Lihat semua</Link></div><div className="mt-4 divide-y divide-slate-100">{dashboard.devices.slice(0,5).map((device) => <div key={device.id} className="flex items-center justify-between gap-3 py-3"><div className="flex min-w-0 items-center gap-3"><span className="rounded-xl bg-slate-100 p-2.5 text-slate-600"><LockKeyhole size={18} /></span><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{device.lockName}</p><p className="truncate text-xs text-slate-500">{device.rooms[0]?.roomCode ?? "Belum dipetakan"} · Baterai {device.batteryLevel == null ? "—" : `${device.batteryLevel}%`}</p></div></div><StatusPill value={device.onlineStatus} /></div>)}{!dashboard.devices.length && <p className="py-8 text-center text-sm text-slate-400">Belum ada perangkat tersinkron.</p>}</div></section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-slate-900">Kondisi integrasi</h2><div className="mt-4 space-y-4"><div className="flex items-center gap-3"><span className="rounded-lg bg-emerald-50 p-2 text-emerald-600"><CheckCircle2 size={18} /></span><div><p className="text-sm font-medium text-slate-800">TTLock Open Platform</p><p className="text-xs text-slate-500">Client credentials melalui environment server</p></div></div><div className="flex items-center gap-3"><span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><Router size={18} /></span><div><p className="text-sm font-medium text-slate-800">Gateway G2</p><p className="text-xs text-slate-500">Relasi gateway dan lock disinkronkan dari cloud</p></div></div><div className="flex items-center gap-3"><span className="rounded-lg bg-amber-50 p-2 text-amber-600"><KeyRound size={18} /></span><div><p className="text-sm font-medium text-slate-800">PIN akses penghuni</p><p className="text-xs text-slate-500">Perintah remote lain menunggu validasi fitur dan konfigurasi tiap perangkat</p></div></div></div></section>
        </div>
      </>}

      {tab === "devices" && <DeviceList dashboard={dashboard} canManage={canManage} busy={busy} />}
      {tab === "access" && <AccessPanel dashboard={dashboard} canManage={canManage} busy={busy} />}
      {tab === "gateways" && <GatewayList dashboard={dashboard} />}
      {tab === "activity" && <ActivityList dashboard={dashboard} />}

      <p className="text-xs text-slate-400">Informasi status merupakan data terakhir yang disinkronkan dari TTLock Cloud. Status online gateway tidak selalu berarti lock berhasil dibuka secara fisik.</p>
    </div>
  );
}
