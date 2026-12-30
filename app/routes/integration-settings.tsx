import { data, Form, Link, useActionData, useLoaderData, useNavigation } from "react-router";
import { Buffer } from "node:buffer";
import { Activity, AlertTriangle, CheckCircle2, Cloud, CreditCard, ExternalLink, LockKeyhole, RefreshCw, ShieldCheck, Webhook, XCircle } from "lucide-react";
import { requirePermission } from "../lib/auth.server";
import { prisma } from "../lib/db.server";
import { syncTTLockAccount, SmartLockDomainError } from "../modules/smart-lock/services/smart-lock-service.server";
import { isTTLockConfigured } from "../modules/smart-lock/providers/ttlock/ttlock-client.server";

function actor(request: Request, auth: { organization: { id: string }; user: { id: string } }) {
  return {
    organizationId: auth.organization.id,
    userId: auth.user.id,
    ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? undefined,
    userAgent: request.headers.get("user-agent") ?? undefined,
  };
}

function hasValue(name: string) {
  return Boolean(process.env[name]?.trim());
}

export async function loader({ request }: { request: Request }) {
  const auth = await requirePermission(request, "integrations.manage");
  const account = await prisma.lockAccount.findFirst({
    prisma.lockAccount.findFirst({
      where: { organizationId: auth.organization.id, provider: { code: "TTLOCK" } },
      include: {
        _count: { select: { devices: true, gateways: true } },
      },
      orderBy: { createdAt: "desc" },
    });

  const ttlockClientConfigured = hasValue("TTLOCK_CLIENT_ID") && hasValue("TTLOCK_CLIENT_SECRET");
  const ttlockApiConfigured = (() => { try { const url = new URL(process.env.TTLOCK_API_BASE_URL ?? ""); return url.protocol === "https:"; } catch { return false; } })();
  const encryptionKey = process.env.TTLOCK_TOKEN_ENCRYPTION_KEY;
  const ttlockEncryptionConfigured = Boolean(encryptionKey && Buffer.from(encryptionKey, "base64").length === 32);
  const ttlockConfigured = isTTLockConfigured();
  const midtrans = {
    serverKey: hasValue("MIDTRANS_SERVER_KEY"),
    clientKey: hasValue("MIDTRANS_CLIENT_KEY"),
    signatureSecret: hasValue("MIDTRANS_SIGNATURE_SECRET_KEY"),
    merchantId: hasValue("MIDTRANS_MERCHANT_ID"),
    environment: process.env.MIDTRANS_ENVIRONMENT === "production" ? "production" : "sandbox",
  };

  return {
    ttlock: {
      configured: ttlockConfigured,
      clientConfigured: ttlockClientConfigured,
      apiConfigured: ttlockApiConfigured,
      encryptionConfigured: ttlockEncryptionConfigured,
      account: account ? {
        id: account.id,
        accountName: account.accountName,
        externalUserId: account.externalUserId,
        status: account.status,
        tokenExpiresAt: account.tokenExpiresAt,
        deviceCount: account._count.devices,
        gatewayCount: account._count.gateways,
      } : null,
      canSync: auth.permissions.includes("smart_lock.manage"),
    },
    midtrans: {
      ...midtrans,
      configured: midtrans.serverKey && midtrans.clientKey && midtrans.signatureSecret,
    },
    endpoints: {
      midtrans: new URL("/api/webhooks/midtrans", request.url).toString(),
      ttlock: new URL("/api/webhooks/ttlock", request.url).toString(),
    },
  };
}

export async function action({ request }: { request: Request }) {
  const auth = await requirePermission(request, "smart_lock.manage");
  const form = await request.formData();
  const accountId = String(form.get("accountId") ?? "").trim();
  if (!accountId) return data({ ok: false, message: "Akun TTLock tidak valid." }, { status: 400 });

  try {
    const result = await syncTTLockAccount(actor(request, auth), accountId);
    return data({
      ok: true,
      message: `Pemeriksaan melalui sinkronisasi TTLock selesai: ${result.lockCount} perangkat dan ${result.gatewayCount} gateway ditemukan.`,
    });
  } catch (error) {
    if (error instanceof SmartLockDomainError) {
      return data({ ok: false, message: error.message }, { status: error.status });
    }
    console.error("[integration-settings.ttlock-sync]", error);
    return data({ ok: false, message: "Koneksi TTLock gagal diperiksa. Periksa konfigurasi server dan log aplikasi." }, { status: 502 });
  }
}

function ConfigItem({ label, ready, detail }: { label: string; ready: boolean; detail: string }) {
  return (
    <div className="flex items-start gap-3 py-3">
      {ready ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" /> : <XCircle size={18} className="mt-0.5 shrink-0 text-rose-500" />}
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-800">{label}</p>
        <p className="mt-0.5 text-xs text-slate-500">{detail}</p>
      </div>
      <span className={`ml-auto shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${ready ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{ready ? "Tersedia" : "Belum diatur"}</span>
    </div>
  );
}

export default function IntegrationSettingsRoute() {
  const loaded = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const { ttlock, midtrans, endpoints } = loaded;

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500"><ShieldCheck size={15} /> Administrasi sistem</div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Pengaturan Integrasi</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">Pantau kesiapan koneksi layanan eksternal. Kredensial rahasia dikelola melalui environment server dan tidak pernah ditampilkan di halaman ini.</p>
      </div>

      {result?.message && (
        <div className={`flex items-start gap-2 rounded-xl border p-4 text-sm ${result.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
          {result.ok ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <p>{result.message}</p>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-start justify-between border-b border-slate-100 p-5">
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-sky-50 p-3 text-sky-700"><CreditCard size={21} /></span>
              <div><h2 className="font-bold text-slate-900">Midtrans</h2><p className="mt-0.5 text-xs text-slate-500">Payment gateway</p></div>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${midtrans.configured ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{midtrans.configured ? "Konfigurasi tersedia" : "Perlu konfigurasi"}</span>
          </div>
          <div className="px-5">
            <div className="flex items-center justify-between border-b border-slate-100 py-3">
              <span className="text-sm text-slate-600">Environment</span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold uppercase text-slate-700">{midtrans.environment}</span>
            </div>
            <ConfigItem label="Server Key" ready={midtrans.serverKey} detail="Kredensial server untuk API transaksi." />
            <ConfigItem label="Client Key" ready={midtrans.clientKey} detail="Kunci publik yang digunakan pada alur pembayaran." />
            <ConfigItem label="Signature Secret" ready={midtrans.signatureSecret} detail="Digunakan untuk verifikasi notifikasi webhook." />
            <ConfigItem label="Merchant ID" ready={midtrans.merchantId} detail="Identitas merchant; opsional pada konfigurasi saat ini." />
          </div>
          <div className="border-t border-slate-100 bg-slate-50 px-5 py-4">
            <div className="flex items-center gap-2 text-xs text-slate-600"><Webhook size={15} /> Endpoint notifikasi</div>
            <p className="mt-1 break-all font-mono text-xs text-slate-700">{endpoints.midtrans}</p>
            <p className="mt-2 text-xs text-slate-500">Status konfigurasi bukan pengujian transaksi langsung. Lakukan verifikasi melalui transaksi sandbox sebelum berpindah ke production.</p>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-start justify-between border-b border-slate-100 p-5">
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-indigo-50 p-3 text-indigo-700"><LockKeyhole size={21} /></span>
              <div><h2 className="font-bold text-slate-900">TTLock</h2><p className="mt-0.5 text-xs text-slate-500">Smart Lock Cloud Platform</p></div>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${ttlock.configured ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{ttlock.configured ? "Server siap" : "Belum siap"}</span>
          </div>
          <div className="px-5">
            <ConfigItem label="OAuth Client ID & Secret" ready={ttlock.clientConfigured} detail="Kredensial aplikasi TTLock tersimpan di environment server." />
            <ConfigItem label="API Base URL (HTTPS)" ready={ttlock.apiConfigured} detail="Alamat API harus menggunakan HTTPS." />
            <ConfigItem label="Token encryption key" ready={ttlock.encryptionConfigured} detail="Kunci enkripsi token harus valid 32 byte dalam format Base64." />
            <div className="border-t border-slate-100 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-800">Akun TTLock organisasi</p>
                {ttlock.account && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{ttlock.account.status}</span>}
              </div>
              {ttlock.account ? (
                <>
                  <p className="mt-2 text-sm text-slate-700">{ttlock.account.accountName}</p>
                  <p className="mt-1 text-xs text-slate-500">UID: {ttlock.account.externalUserId ?? "—"} · {ttlock.account.deviceCount} lock · {ttlock.account.gatewayCount} gateway</p>
                  <p className="mt-1 text-xs text-slate-500">Token berakhir: {ttlock.account.tokenExpiresAt ? new Date(ttlock.account.tokenExpiresAt).toLocaleString("id-ID") : "Belum tersedia"}</p>
                </>
              ) : <p className="mt-2 text-sm text-slate-500">Belum ada akun TTLock yang dihubungkan.</p>}
            </div>
          </div>
          <div className="border-t border-slate-100 bg-slate-50 px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><p className="text-xs text-slate-600">Webhook perangkat</p><p className="mt-1 break-all font-mono text-xs text-slate-700">{endpoints.ttlock}</p></div>
              <div className="flex flex-wrap gap-2">
                <Link to="/smart-lock" className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Kelola akun <ExternalLink size={13} /></Link>
                {ttlock.account && ttlock.canSync && <Form method="post"><input type="hidden" name="accountId" value={ttlock.account.id} /><button disabled={busy || !ttlock.configured} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"><RefreshCw size={13} className={busy ? "animate-spin" : ""} /> Uji koneksi & sinkronkan</button></Form>}
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-3"><span className="rounded-xl bg-emerald-50 p-3 text-emerald-700"><ShieldCheck size={20} /></span><div><h2 className="font-bold text-slate-900">Keamanan kredensial</h2><p className="mt-1 text-sm text-slate-500">Kredensial integrasi tidak disimpan melalui form browser. Atur atau rotasi secret pada environment server/secret manager, lalu restart atau deploy ulang aplikasi sesuai infrastruktur.</p></div></div>
        <div className="mt-4 grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
          <p className="rounded-xl bg-slate-50 p-3">Jangan menaruh secret di source code, file frontend, URL, atau log aplikasi.</p>
          <p className="rounded-xl bg-slate-50 p-3">Batasi akses halaman ini dengan permission <code>integrations.manage</code>; operasi Smart Lock tetap memerlukan <code>smart_lock.manage</code>.</p>
        </div>
      </section>
    </div>
  );
}
