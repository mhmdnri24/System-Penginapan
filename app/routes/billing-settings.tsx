import { data, Form, Link, useActionData, useLoaderData, useNavigation } from "react-router";
import { Prisma } from "../generated/prisma/client";
import { PageHeader } from "../components/page-header";
import { Alert, Button, Field, Input, Select } from "../components/ui";
import { requirePermission } from "../lib/auth.server";
import { prisma } from "../lib/db.server";
import { updatePropertySettings } from "./properties/services/property-settings-service.server";
import { propertySettingsSchema } from "./properties/schemas/property-settings-schema";

const money = (value: number | string) =>
  `Rp ${Number(value).toLocaleString("id-ID", { maximumFractionDigits: 0 })}`;

function actor(request: Request, auth: { organization: { id: string }; user: { id: string } }) {
  return {
    organizationId: auth.organization.id,
    userId: auth.user.id,
    ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
    userAgent: request.headers.get("user-agent") ?? undefined,
  };
}

export async function loader({ request }: { request: Request }) {
  const auth = await requirePermission(request, "billing_settings.manage");
  const url = new URL(request.url);
  const properties = await prisma.property.findMany({
    where: { organizationId: auth.organization.id },
    select: { id: true, code: true, name: true, status: true },
    orderBy: { name: "asc" },
  });
  const requestedId = url.searchParams.get("propertyId");
  const property = properties.find((item) => item.id === requestedId) ?? properties[0] ?? null;
  if (!property) {
    return { properties, property: null, settings: propertySettingsSchema.parse({}), rooms: [], canManage: auth.permissions.includes("billing_settings.manage") };
  }

  const pageSize = 10;
  const totalRooms = await prisma.room.count({
    where: { floor: { building: { propertyId: property.id } } },
  });
  const totalPages = Math.max(1, Math.ceil(totalRooms / pageSize));
  const requestedPage = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(requestedPage)
    ? Math.min(Math.max(requestedPage, 1), totalPages)
    : 1;

  const [settings, rooms] = await Promise.all([
    prisma.propertySetting.findUnique({ where: { propertyId: property.id } }),
    prisma.room.findMany({
      where: { floor: { building: { propertyId: property.id } } },
      include: { roomType: true, floor: { include: { building: true } } },
      orderBy: [{ floor: { building: { name: "asc" } } }, { code: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    properties,
    property,
    settings: settings ?? propertySettingsSchema.parse({}),
    rooms: rooms.map((room) => ({
      id: room.id,
      code: room.code,
      name: room.name,
      typeName: room.roomType.name,
      location: `${room.floor.building.name} · ${room.floor.name ?? `Lantai ${room.floor.floorNumber}`}`,
      monthlyPrice: Number(room.monthlyPrice),
      depositAmount: Number(room.depositAmount),
      status: room.status,
    })),
    pagination: {
      page,
      pageSize,
      totalRooms,
      totalPages,
      from: totalRooms === 0 ? 0 : (page - 1) * pageSize + 1,
      to: Math.min(page * pageSize, totalRooms),
    },
    canManage: auth.permissions.includes("billing_settings.manage"),
  };
}

export async function action({ request }: { request: Request }) {
  const auth = await requirePermission(request, "billing_settings.manage");
  const form = await request.formData();
  const propertyId = String(form.get("propertyId") ?? "");
  const intent = String(form.get("intent") ?? "");

  try {
    const context = actor(request, auth);
    if (intent === "save-settings") {
      const input = {
        timezone: String(form.get("timezone") ?? "Asia/Jakarta"),
        gracePeriodDays: form.get("gracePeriodDays"),
        autoSuspendAccess: form.get("autoSuspendAccess") === "on",
        invoiceGenerationDay: form.get("invoiceGenerationDay"),
        defaultDueDay: form.get("defaultDueDay"),
        billingAnchorDay: form.get("billingAnchorDay"),
        invoiceGenerationOffsetDays: form.get("invoiceGenerationOffsetDays"),
        defaultDueOffsetDays: form.get("defaultDueOffsetDays"),
        prorataMethod: String(form.get("prorataMethod") ?? ""),
        shortStayPricingMode: String(form.get("shortStayPricingMode") ?? ""),
        minimumChargeDays: form.get("minimumChargeDays"),
        shortStayMarkupPercent: form.get("shortStayMarkupPercent"),
        shortStayMaxDays: form.get("shortStayMaxDays"),
        roundingMode: String(form.get("roundingMode") ?? ""),
        lateFeeType: String(form.get("lateFeeType") ?? ""),
        lateFeeValue: form.get("lateFeeValue"),
      };
      await updatePropertySettings(context, propertyId, input);
      return data({ ok: true, message: "Pengaturan billing berhasil disimpan." });
    }

    if (intent === "save-room-price") {
      const roomId = String(form.get("roomId") ?? "");
      const monthlyPrice = Number(form.get("monthlyPrice"));
      const depositAmount = Number(form.get("depositAmount"));
      if (!roomId || !Number.isFinite(monthlyPrice) || monthlyPrice < 0 || !Number.isFinite(depositAmount) || depositAmount < 0) {
        return data({ ok: false, message: "Harga sewa dan deposit harus berupa angka nol atau lebih." }, { status: 400 });
      }
      const room = await prisma.room.findFirst({
        where: { id: roomId, floor: { building: { property: { id: propertyId, organizationId: auth.organization.id } } } },
        select: { id: true, code: true },
      });
      if (!room) return data({ ok: false, message: "Kamar tidak ditemukan pada properti ini." }, { status: 404 });
      await prisma.$transaction(async (tx) => {
        await tx.room.update({
          where: { id: roomId },
          data: { monthlyPrice: new Prisma.Decimal(monthlyPrice), depositAmount: new Prisma.Decimal(depositAmount) },
        });
        await tx.activityLog.create({
          data: {
            organizationId: auth.organization.id,
            userId: auth.user.id,
            action: "room.pricing_updated",
            entityType: "Room",
            entityId: room.id,
            description: `Memperbarui tarif kamar ${room.code}`,
            metadata: { propertyId, monthlyPrice, depositAmount },
            ipAddress: context.ipAddress ?? null,
            userAgent: context.userAgent ?? null,
          },
        });
      });
      return data({ ok: true, message: `Tarif kamar ${room.code} berhasil diperbarui.` });
    }

    return data({ ok: false, message: "Aksi tidak dikenal." }, { status: 400 });
  } catch (error) {
    if (error instanceof Error && "issues" in error) {
      return data({ ok: false, message: "Periksa kembali nilai pengaturan billing." }, { status: 400 });
    }
    console.error("Billing settings action failed:", error);
    return data({ ok: false, message: "Pengaturan gagal disimpan. Periksa data dan coba kembali." }, { status: 400 });
  }
}

export default function BillingSettingsRoute() {
  const loaded = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const s = loaded.settings;

  return (
    <div className="space-y-5">
      <PageHeader title="Tarif & Billing" description="Kelola tarif kamar dan aturan penagihan per properti." />
      {result?.message && <Alert tone={result.ok ? "success" : "danger"} title={result.message} />}

      <section className="dashboard-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Properti aktif</p>
          <h2 className="mt-1 text-xl font-bold text-slate-800">{loaded.property ? loaded.property.name : "Belum ada properti"}</h2>
          {loaded.property && <p className="mt-1 text-sm text-slate-500">{loaded.property.code}</p>}
        </div>
        <Form method="get" className="flex flex-wrap items-end gap-2">
          <Field label="Pilih properti">
            <Select name="propertyId" defaultValue={loaded.property?.id ?? ""} disabled={!loaded.properties.length}>
              {loaded.properties.map((property) => <option key={property.id} value={property.id}>{property.code} — {property.name}</option>)}
            </Select>
          </Field>
          <Button type="submit" disabled={!loaded.properties.length}>Tampilkan</Button>
        </Form>
      </section>

      {!loaded.property ? (
        <section className="dashboard-card p-8 text-center">
          <h2 className="sec-title">Belum ada properti</h2>
          <p className="mt-2 text-sm text-slate-500">Buat properti terlebih dahulu sebelum mengatur tarif dan billing.</p>
          <Link to="/properti/baru" className="btn-primary mt-5 inline-flex rounded-full px-5 py-2.5 text-sm font-semibold">Tambah Properti</Link>
        </section>
      ) : (
        <>
          <section className="dashboard-card space-y-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="sec-title">Aturan Billing</h2>
                <p className="mt-1 text-sm text-slate-500">Aturan default untuk kontrak sewa baru. Kontrak aktif tetap menggunakan snapshot masing-masing.</p>
              </div>
              <span className="rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">Per properti</span>
            </div>

            <Form method="post" className="space-y-6">
              <input type="hidden" name="intent" value="save-settings" />
              <input type="hidden" name="propertyId" value={loaded.property.id} />
              <input type="hidden" name="invoiceGenerationDay" value={s.invoiceGenerationDay} />
              <input type="hidden" name="defaultDueDay" value={s.defaultDueDay} />

              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-800">Kalender & jatuh tempo</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Timezone">
                    <Select name="timezone" defaultValue={s.timezone}>
                      <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
                      <option value="Asia/Makassar">Asia/Makassar (WITA)</option>
                      <option value="Asia/Jayapura">Asia/Jayapura (WIT)</option>
                    </Select>
                  </Field>
                  <Field label="Billing anchor day" hint="Tanggal siklus billing, 1–28">
                    <Input name="billingAnchorDay" type="number" min={1} max={28} defaultValue={s.billingAnchorDay} required />
                  </Field>
                  <Field label="Generate invoice (H-)">
                    <Input name="invoiceGenerationOffsetDays" type="number" min={0} max={30} defaultValue={s.invoiceGenerationOffsetDays} required />
                  </Field>
                  <Field label="Jatuh tempo offset (hari)" hint="Bisa negatif atau positif">
                    <Input name="defaultDueOffsetDays" type="number" min={-15} max={30} defaultValue={s.defaultDueOffsetDays} required />
                  </Field>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-5">
                <h3 className="text-sm font-bold text-slate-800">Perhitungan sewa</h3>
                <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Metode prorata">
                    <Select name="prorataMethod" defaultValue={s.prorataMethod}>
                      <option value="actual_calendar_days">Hari kalender aktual</option>
                      <option value="fixed_30_days">Tetap 30 hari</option>
                    </Select>
                  </Field>
                  <Field label="Mode short stay">
                    <Select name="shortStayPricingMode" defaultValue={s.shortStayPricingMode}>
                      <option value="none">Tanpa penyesuaian</option>
                      <option value="markup">Markup</option>
                      <option value="minimum_days">Minimum hari</option>
                      <option value="combined">Minimum hari + markup</option>
                    </Select>
                  </Field>
                  <Field label="Minimum charge (hari)">
                    <Input name="minimumChargeDays" type="number" min={1} max={365} defaultValue={s.minimumChargeDays} required />
                  </Field>
                  <Field label="Markup short stay (%)">
                    <Input name="shortStayMarkupPercent" type="number" min={0} step="0.001" defaultValue={String(s.shortStayMarkupPercent)} required />
                  </Field>
                  <Field label="Batas short stay (hari)">
                    <Input name="shortStayMaxDays" type="number" min={1} max={60} defaultValue={s.shortStayMaxDays} required />
                  </Field>
                  <Field label="Metode pembulatan">
                    <Select name="roundingMode" defaultValue={s.roundingMode}>
                      <option value="HALF_UP">Half up</option>
                      <option value="HALF_EVEN">Half even</option>
                      <option value="FLOOR">Floor</option>
                      <option value="CEIL">Ceil</option>
                    </Select>
                  </Field>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-5">
                <h3 className="text-sm font-bold text-slate-800">Denda & akses</h3>
                <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Grace period (hari)">
                    <Input name="gracePeriodDays" type="number" min={0} max={90} defaultValue={s.gracePeriodDays} required />
                  </Field>
                  <Field label="Jenis denda">
                    <Select name="lateFeeType" defaultValue={s.lateFeeType}>
                      <option value="fixed">Nominal tetap (IDR)</option>
                      <option value="percent">Persentase</option>
                    </Select>
                  </Field>
                  <Field label="Nilai denda">
                    <Input name="lateFeeValue" type="number" min={0} step="0.001" defaultValue={String(s.lateFeeValue)} required />
                  </Field>
                </div>
                <label className="mt-4 flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <input type="checkbox" name="autoSuspendAccess" defaultChecked={s.autoSuspendAccess} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600" />
                  <span><span className="block font-semibold text-slate-800">Suspend akses otomatis</span><span className="mt-1 block text-xs text-slate-500">Aktifkan kebijakan suspend setelah masa tenggang. Pastikan aturan otomasi akses telah dikonfigurasi.</span></span>
                </label>
              </div>

              {loaded.canManage && <div className="flex justify-end border-t border-slate-100 pt-4"><Button type="submit" loading={busy}>Simpan Pengaturan</Button></div>}
            </Form>
          </section>

          <section className="dashboard-card space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="sec-title">Master Tarif Kamar</h2>
                <p className="mt-1 text-sm text-slate-500">Harga default yang digunakan sebagai referensi saat membuat kontrak sewa.</p>
              </div>
              <Link to="/kamar" className="soft inline-flex items-center rounded-full px-4 py-2 text-xs font-semibold">Kelola data kamar</Link>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr><th className="px-4 py-3 text-left">Kamar</th><th className="px-4 py-3 text-left">Lokasi</th><th className="px-4 py-3 text-left">Tipe</th><th className="px-4 py-3 text-left">Tarif bulanan</th><th className="px-4 py-3 text-left">Deposit</th><th className="px-4 py-3 text-right">Aksi</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loaded.rooms.map((room) => (
                    <tr key={room.id} className="hover:bg-emerald-50/30">
                      <td className="px-4 py-3"><span className="font-bold text-slate-800">{room.code}</span>{room.name && <span className="mt-0.5 block text-xs text-slate-500">{room.name}</span>}</td>
                      <td className="px-4 py-3 text-slate-600">{room.location}</td>
                      <td className="px-4 py-3"><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">{room.typeName}</span></td>
                      <td className="px-4 py-3 font-semibold">{money(room.monthlyPrice)}</td>
                      <td className="px-4 py-3">{money(room.depositAmount)}</td>
                      <td className="px-4 py-3 text-right">
                        {loaded.canManage ? <details className="relative inline-block text-left"><summary className="soft cursor-pointer list-none rounded-full px-4 py-2 text-xs font-semibold">Ubah tarif</summary><div className="absolute right-0 z-20 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xl"><Form method="post" className="space-y-3"><input type="hidden" name="intent" value="save-room-price"/><input type="hidden" name="propertyId" value={loaded.property.id}/><input type="hidden" name="roomId" value={room.id}/><Field label="Tarif bulanan"><Input name="monthlyPrice" type="number" min={0} step="1" defaultValue={room.monthlyPrice} required/></Field><Field label="Deposit"><Input name="depositAmount" type="number" min={0} step="1" defaultValue={room.depositAmount} required/></Field><Button type="submit" loading={busy} className="w-full">Simpan tarif</Button></Form></div></details> : <span className="text-xs text-slate-400">Hanya lihat</span>}
                      </td>
                    </tr>
                  ))}
                  {!loaded.rooms.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">Belum ada kamar pada properti ini.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-500">
                Menampilkan {loaded.pagination.from}–{loaded.pagination.to} dari {loaded.pagination.totalRooms} kamar
              </p>
              <nav aria-label="Navigasi halaman tarif kamar" className="flex items-center gap-2">
                <Link
                  to={`?propertyId=${encodeURIComponent(loaded.property.id)}&page=${Math.max(1, loaded.pagination.page - 1)}`}
                  aria-disabled={loaded.pagination.page <= 1}
                  className={`rounded-full border px-3 py-2 text-xs font-semibold ${loaded.pagination.page <= 1 ? "pointer-events-none border-slate-100 text-slate-300" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
                >
                  Sebelumnya
                </Link>
                <span className="min-w-20 text-center text-xs font-semibold text-slate-600">
                  Halaman {loaded.pagination.page} / {loaded.pagination.totalPages}
                </span>
                <Link
                  to={`?propertyId=${encodeURIComponent(loaded.property.id)}&page=${Math.min(loaded.pagination.totalPages, loaded.pagination.page + 1)}`}
                  aria-disabled={loaded.pagination.page >= loaded.pagination.totalPages}
                  className={`rounded-full border px-3 py-2 text-xs font-semibold ${loaded.pagination.page >= loaded.pagination.totalPages ? "pointer-events-none border-slate-100 text-slate-300" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
                >
                  Berikutnya
                </Link>
              </nav>
            </div>
            <p className="text-xs text-slate-500">Perubahan tarif master tidak mengubah nilai rental yang sudah disepakati pada kontrak aktif.</p>
          </section>
        </>
      )}
    </div>
  );
}
