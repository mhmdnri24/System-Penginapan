import { Form, Link, useLocation } from "react-router";
import { PageHeader } from "../../../components/page-header";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
} from "../../../components/ui";
import {
  BILLING_LABELS,
  READING_LABELS,
  UTILITY_LABELS,
} from "../types/utility-types";

type Dashboard = Awaited<
  ReturnType<
    typeof import("../services/utility-service.server").getUtilityDashboard
  >
>;
type Props = {
  dashboard: Dashboard;
  canManage: boolean;
  busy: boolean;
  message?: { ok?: boolean; message?: string };
};
const money = (value: number | null | undefined) =>
  value == null
    ? "—"
    : new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
      }).format(value);
const dateValue = (value: Date | string | null | undefined) =>
  value ? new Date(value).toLocaleDateString("id-ID") : "—";
const dateInput = () => new Date().toISOString().slice(0, 10);
const th =
  "whitespace-nowrap px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-500";
const td = "whitespace-nowrap px-4 py-3 align-middle";
const field =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100";

export function UtilityList({ dashboard, canManage, busy, message }: Props) {
  const location = useLocation();
  const currentTab =
    new URLSearchParams(location.search).get("tab") ?? "readings";
  const tabs = [
    {
      id: "readings",
      label: "Pencatatan Meter",
      count: dashboard.readings.length,
    },
    { id: "meters", label: "Meter", count: dashboard.meters.length },
    {
      id: "configs",
      label: "Konfigurasi Tarif",
      count: dashboard.configs.length,
    },
  ];
  const tabHref = (tab: string) => `/utilitas?tab=${tab}`;
  const selectedMeter = dashboard.meters.find((m) => m.isActive);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Utilitas"
        description="Kelola tarif listrik dan air, meter kamar, serta pencatatan pemakaian untuk kebutuhan penagihan."
      />
      {message?.message && (
        <Alert
          tone={message.ok ? "success" : "danger"}
          title={message.message}
        />
      )}
      <section
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Ringkasan utilitas"
      >
        {[
          {
            label: "Kamar terdaftar",
            value: dashboard.statistics.rooms,
            note: "Kamar dalam organisasi",
            color: "kpi-green",
            symbol: "K",
          },
          {
            label: "Meter aktif",
            value: dashboard.statistics.activeMeters,
            note: "Meter siap dicatat",
            color: "kpi-blue",
            symbol: "M",
          },
          {
            label: "Tarif aktif",
            value: dashboard.statistics.activeConfigs,
            note: "Konfigurasi berjalan",
            color: "kpi-orange",
            symbol: "Rp",
          },
          {
            label: "Pencatatan draft",
            value: dashboard.statistics.draftReadings,
            note: "Menunggu konfirmasi",
            color: "kpi-purple",
            symbol: "D",
          },
        ].map((item) => (
          <article
            key={item.label}
            className={`dashboard-card dashboard-kpi ${item.color}`}
          >
            <div className="relative z-10 flex items-center gap-4">
              <span className="kpi-icon shrink-0 text-lg font-extrabold">
                {item.symbol}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-500">
                  {item.label}
                </p>
                <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-800">
                  {item.value.toLocaleString("id-ID")}
                </p>
                <p className="mt-1 text-xs text-slate-400">{item.note}</p>
              </div>
            </div>
          </article>
        ))}
      </section>
      <section className="dashboard-card overflow-hidden">
        <div className="border-b border-slate-100/80 p-4 sm:p-5">
          <nav
            aria-label="Bagian utilitas"
            className="inset flex flex-wrap gap-1 rounded-full p-1"
          >
            {tabs.map((tab) => (
              <Link
                key={tab.id}
                to={tabHref(tab.id)}
                className={`nav-link ${currentTab === tab.id ? "nav-link-active" : ""}`}
              >
                {tab.label}
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                  {tab.count}
                </span>
              </Link>
            ))}
          </nav>
        </div>
        {currentTab === "configs" && (
          <div className="space-y-5 p-4 sm:p-6">
            <div>
              <h2 className="sec-title">
                Konfigurasi Tarif Utilitas
              </h2>
              <p className="sub mt-1">
                Atur skema biaya listrik dan air untuk setiap kamar. Konfigurasi
                aktif sebelumnya akan dinonaktifkan saat tarif baru diaktifkan.
              </p>
            </div>
            {canManage && (
              <Form
                method="post"
                className="grid gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 shadow-sm md:grid-cols-2 xl:grid-cols-4"
              >
                <input type="hidden" name="intent" value="create-config" />
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Kamar
                  <select
                    className={field}
                    name="roomId"
                    required
                    defaultValue=""
                  >
                    <option value="">Pilih kamar</option>
                    {dashboard.rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Jenis utilitas
                  <select className={field} name="utilityType">
                    <option value="electricity">Listrik</option>
                    <option value="water">Air</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Metode tagihan
                  <select className={field} name="billingType">
                    <option value="metered">Sesuai meter</option>
                    <option value="fixed">Tarif tetap</option>
                    <option value="included">Termasuk sewa</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Nominal tarif tetap (Rp)
                  <Input
                    name="fixedAmount"
                    type="number"
                    min="0"
                    step="1"
                    placeholder="Contoh: 50000"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Harga per unit (Rp)
                  <Input
                    name="unitPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Contoh: 1500"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Berlaku mulai
                  <Input
                    name="effectiveFrom"
                    type="date"
                    required
                    defaultValue={dateInput()}
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Berlaku sampai
                  <Input name="effectiveUntil" type="date" />
                </label>
                <label className="flex items-center gap-2 self-end pb-3 text-sm text-slate-600">
                  <input type="hidden" name="isActive" value="false" />
                  <input
                    type="checkbox"
                    name="isActive"
                    value="true"
                    defaultChecked
                  />{" "}
                  Aktifkan tarif
                </label>
                <div className="md:col-span-2 xl:col-span-4">
                  <Button
                    type="submit"
                    disabled={busy || dashboard.rooms.length === 0}
                  >
                    Simpan konfigurasi tarif
                  </Button>
                </div>
              </Form>
            )}
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
              <table className="w-full min-w-[880px] text-sm">
                <thead className="bg-slate-50/90">
                  <tr>
                    {[
                      "Kamar",
                      "Jenis",
                      "Metode",
                      "Tarif tetap",
                      "Harga/unit",
                      "Masa berlaku",
                      "Status",
                      "Aksi",
                    ].map((x) => (
                      <th key={x} className={th}>
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dashboard.configs.map((c) => (
                    <tr key={c.id} className="transition-colors hover:bg-emerald-50/30">
                      <td className={td}>
                        <b>{c.roomCode}</b>
                        <p className="text-xs text-slate-500">
                          {c.propertyName} · {c.buildingName}
                        </p>
                      </td>
                      <td className={td}>{UTILITY_LABELS[c.utilityType]}</td>
                      <td className={td}>{BILLING_LABELS[c.billingType]}</td>
                      <td className={td}>{money(c.fixedAmount)}</td>
                      <td className={td}>{money(c.unitPrice)}</td>
                      <td className={td}>
                        {dateValue(c.effectiveFrom)} –{" "}
                        {dateValue(c.effectiveUntil)}
                      </td>
                      <td className={td}>
                        <Badge tone={c.isActive ? "mint" : "neutral"} dot>
                          {c.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </td>
                      <td className={td}>
                        {canManage && (
                          <Form method="post">
                            <input
                              type="hidden"
                              name="intent"
                              value="toggle-config"
                            />
                            <input type="hidden" name="id" value={c.id} />
                            <input
                              type="hidden"
                              name="nextStatus"
                              value={String(!c.isActive)}
                            />
                            <button
                              className="inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                              disabled={busy}
                            >
                              {c.isActive ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                          </Form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {dashboard.configs.length === 0 && (
                <EmptyState
                  title="Belum ada konfigurasi tarif"
                  description="Tambahkan tarif listrik atau air untuk kamar."
                />
              )}
            </div>
          </div>
        )}
        {currentTab === "meters" && (
          <div className="space-y-5 p-4 sm:p-6">
            <div>
              <h2 className="sec-title">
                Meter Utilitas
              </h2>
              <p className="sub mt-1">
                Daftarkan nomor meter fisik listrik atau air yang terpasang pada
                kamar.
              </p>
            </div>
            {canManage && (
              <Form
                method="post"
                className="grid gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 shadow-sm md:grid-cols-2 xl:grid-cols-4"
              >
                <input type="hidden" name="intent" value="create-meter" />
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Kamar
                  <select
                    className={field}
                    name="roomId"
                    required
                    defaultValue=""
                  >
                    <option value="">Pilih kamar</option>
                    {dashboard.rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Jenis utilitas
                  <select className={field} name="utilityType">
                    <option value="electricity">Listrik</option>
                    <option value="water">Air</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Nomor meter
                  <Input
                    name="meterNumber"
                    required
                    placeholder="Nomor pada perangkat"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Satuan
                  <Input
                    name="unit"
                    required
                    defaultValue="kWh"
                    placeholder="kWh / m³"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Tanggal pemasangan
                  <Input name="installedAt" type="date" />
                </label>
                <label className="flex items-center gap-2 self-end pb-3 text-sm text-slate-600">
                  <input type="hidden" name="isActive" value="false" />
                  <input
                    type="checkbox"
                    name="isActive"
                    value="true"
                    defaultChecked
                  />{" "}
                  Meter aktif
                </label>
                <div className="flex items-end xl:col-span-2">
                  <Button
                    type="submit"
                    disabled={busy || dashboard.rooms.length === 0}
                  >
                    Daftarkan meter
                  </Button>
                </div>
              </Form>
            )}
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-slate-50/90">
                  <tr>
                    {[
                      "Kamar",
                      "Jenis utilitas",
                      "Nomor meter",
                      "Satuan",
                      "Pemasangan",
                      "Pencatatan",
                      "Status",
                      "Aksi",
                    ].map((x) => (
                      <th key={x} className={th}>
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dashboard.meters.map((m) => (
                    <tr key={m.id} className="transition-colors hover:bg-emerald-50/30">
                      <td className={td}>
                        <b>{m.roomCode}</b>
                        <p className="text-xs text-slate-500">
                          {m.propertyName} · {m.buildingName}
                        </p>
                      </td>
                      <td className={td}>{UTILITY_LABELS[m.utilityType]}</td>
                      <td className={td}>{m.meterNumber}</td>
                      <td className={td}>{m.unit}</td>
                      <td className={td}>{dateValue(m.installedAt)}</td>
                      <td className={td}>{m.readingCount} kali</td>
                      <td className={td}>
                        <Badge tone={m.isActive ? "mint" : "neutral"} dot>
                          {m.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </td>
                      <td className={td}>
                        {canManage && (
                          <Form method="post">
                            <input
                              type="hidden"
                              name="intent"
                              value="toggle-meter"
                            />
                            <input type="hidden" name="id" value={m.id} />
                            <input
                              type="hidden"
                              name="nextStatus"
                              value={String(!m.isActive)}
                            />
                            <button
                              className="inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                              disabled={busy}
                            >
                              {m.isActive ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                          </Form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {dashboard.meters.length === 0 && (
                <EmptyState
                  title="Belum ada meter"
                  description="Daftarkan meter listrik atau air untuk mulai mencatat pemakaian."
                />
              )}
            </div>
          </div>
        )}
        {currentTab === "readings" && (
          <div className="space-y-5 p-4 sm:p-6">
            <div>
              <h2 className="sec-title">
                Pencatatan Meter
              </h2>
              <p className="sub mt-1">
                Masukkan angka meter terbaru. Konsumsi dihitung otomatis dari
                pencatatan terakhir.
              </p>
            </div>
            {canManage && (
              <Form
                method="post"
                className="grid gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 shadow-sm md:grid-cols-2 xl:grid-cols-4"
              >
                <input type="hidden" name="intent" value="create-reading" />
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Meter aktif
                  <select
                    className={field}
                    name="utilityMeterId"
                    required
                    defaultValue=""
                  >
                    <option value="">Pilih meter</option>
                    {dashboard.meters
                      .filter((m) => m.isActive)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.roomCode} · {UTILITY_LABELS[m.utilityType]} ·{" "}
                          {m.meterNumber}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Tanggal pencatatan
                  <Input
                    name="readingDate"
                    type="date"
                    required
                    defaultValue={dateInput()}
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Angka meter sekarang
                  <Input
                    name="currentValue"
                    type="number"
                    min="0"
                    step="0.001"
                    required
                    placeholder="Contoh: 1250.500"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600">
                  Harga per unit (opsional)
                  <Input
                    name="unitPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Gunakan tarif aktif jika kosong"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-600 md:col-span-2 xl:col-span-3">
                  Catatan
                  <Input
                    name="notes"
                    placeholder="Catatan tambahan (opsional)"
                  />
                </label>
                <div className="flex items-end">
                  <Button type="submit" disabled={busy || !selectedMeter}>
                    Simpan pencatatan
                  </Button>
                </div>
              </Form>
            )}
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
              <table className="w-full min-w-[880px] text-sm">
                <thead className="bg-slate-50/90">
                  <tr>
                    {[
                      "Tanggal",
                      "Kamar",
                      "Jenis",
                      "Meter",
                      "Angka sebelumnya",
                      "Angka sekarang",
                      "Pemakaian",
                      "Biaya estimasi",
                      "Status",
                      "Aksi",
                    ].map((x) => (
                      <th key={x} className={th}>
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dashboard.readings.map((r) => (
                    <tr key={r.id} className="transition-colors hover:bg-emerald-50/30">
                      <td className={td}>{dateValue(r.readingDate)}</td>
                      <td className={td}>
                        <b>{r.roomCode}</b>
                      </td>
                      <td className={td}>
                        {UTILITY_LABELS[r.utilityMeter.utilityType]}
                      </td>
                      <td className={td}>{r.utilityMeter.meterNumber}</td>
                      <td className={td}>
                        {r.previousValue.toLocaleString("id-ID")}
                      </td>
                      <td className={td}>
                        {r.currentValue.toLocaleString("id-ID")}
                      </td>
                      <td className={td}>
                        <b>{r.consumption.toLocaleString("id-ID")}</b>{" "}
                        {r.utilityMeter.unit}
                      </td>
                      <td className={td}>{money(r.amount)}</td>
                      <td className={td}>
                        <Badge
                          tone={
                            r.status === "invoiced"
                              ? "peach"
                              : r.status === "confirmed"
                                ? "mint"
                                : "neutral"
                          }
                        >
                          {READING_LABELS[r.status]}
                        </Badge>
                      </td>
                      <td className={td}>
                        {canManage && r.status === "draft" && !r.hasInvoice && (
                          <Form method="post">
                            <input
                              type="hidden"
                              name="intent"
                              value="confirm-reading"
                            />
                            <input type="hidden" name="id" value={r.id} />
                            <button
                              className="inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                              disabled={busy}
                            >
                              Konfirmasi
                            </button>
                          </Form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {dashboard.readings.length === 0 && (
                <EmptyState
                  title="Belum ada pencatatan"
                  description="Tambahkan meter dan lakukan pencatatan pertama."
                />
              )}
            </div>
            <p className="text-xs text-slate-400">
              Pencatatan yang sudah ditagihkan tidak dapat dikonfirmasi ulang.
              Konfirmasi di sini belum membuat invoice; proses penagihan tetap
              melalui modul Tagihan.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
