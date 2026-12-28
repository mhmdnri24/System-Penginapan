import { useState } from "react";
import { Form, Link } from "react-router";
import { PageHeader } from "../../../components/page-header";
import { Alert, Badge, Button, Tabs } from "../../../components/ui";
import { PropertySettingsForm } from "./property-settings-form";
import type { PropertyDetailRecord } from "../types/property-types";

type Log = {
  id: string;
  action: string;
  description: string | null;
  createdAt: Date | string;
  user?: { name: string | null } | null;
};

type Props = {
  property: PropertyDetailRecord;
  logs: Log[];
  canUpdate: boolean;
  canDelete: boolean;
  busy: boolean;
  message?: { ok?: boolean; message?: string };
};

const TABS = [
  ["overview", "Ringkasan"], ["settings", "Pengaturan"], ["buildings", "Gedung"],
  ["roomTypes", "Tipe kamar"], ["rooms", "Kamar"], ["rentals", "Penyewaan"],
  ["billing", "Tagihan"], ["activity", "Aktivitas"],
].map(([value, label]) => ({ value, label }));

export function PropertyDetail({ property, logs, canUpdate, canDelete, busy, message }: Props) {
  const [tab, setTab] = useState("overview");
  const s = property.settings;
  const active = property.status === "active";

  const values = {
    timezone: s?.timezone ?? "Asia/Jakarta",
    gracePeriodDays: s?.gracePeriodDays ?? 3,
    autoSuspendAccess: s?.autoSuspendAccess ?? false,
    invoiceGenerationDay: s?.invoiceGenerationDay ?? 1,
    defaultDueDay: s?.defaultDueDay ?? 5,
    billingAnchorDay: s?.billingAnchorDay ?? 28,
    invoiceGenerationOffsetDays: s?.invoiceGenerationOffsetDays ?? 3,
    defaultDueOffsetDays: s?.defaultDueOffsetDays ?? 0,
    prorataMethod: s?.prorataMethod ?? "actual_calendar_days",
    shortStayPricingMode: s?.shortStayPricingMode ?? "combined",
    minimumChargeDays: s?.minimumChargeDays ?? 5,
    shortStayMarkupPercent: String(s?.shortStayMarkupPercent ?? "50.00"),
    shortStayMaxDays: s?.shortStayMaxDays ?? 7,
    roundingMode: s?.roundingMode ?? "HALF_UP",
    lateFeeType: s?.lateFeeType ?? "fixed",
    lateFeeValue: String(s?.lateFeeValue ?? "0"),
  };

  const counts = [
    ["Gedung", property._count.buildings],
    ["Tipe kamar", property._count.roomTypes],
    ["Penyewaan", property._count.rentals],
    ["Periode tagihan", property._count.billingPeriods],
    ["Aturan otomatis", property._count.automationRules],
  ] as const;

  return (
    <div className="space-y-4">
      <PageHeader
        title={property.name}
        description={`${property.code}, ${property.address ?? "alamat belum diisi"}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={active ? "mint" : "neutral"} dot>{active ? "Aktif" : "Nonaktif"}</Badge>
            {canUpdate && (
              <Link to={`/properties/${property.id}/edit`} className="btn-primary inline-flex rounded-full px-6 py-2.5 text-sm font-semibold">
                Edit
              </Link>
            )}
            {canDelete && (
              <Form method="post">
                <input type="hidden" name="intent" value="toggle-status" />
                <input type="hidden" name="nextStatus" value={active ? "inactive" : "active"} />
                <Button type="submit" variant="ghost" disabled={busy} className={active ? "text-red-600!" : ""}>
                  {active ? "Nonaktifkan" : "Aktifkan"}
                </Button>
              </Form>
            )}
          </div>
        }
      />

      {message?.message && <Alert tone={message.ok ? "success" : "danger"} title={message.message} />}

      <div className="hide-scroll overflow-x-auto">
        <Tabs items={TABS} value={tab} onChange={setTab} className="bg-white whitespace-nowrap" />
      </div>

      {tab === "overview" && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {counts.map(([label, value]) => (
            <article key={label} className="raised rounded-4xl p-6">
              <p className="text-4xl leading-none">{value}</p>
              <p className="mt-4 text-neutral-600">{label}</p>
            </article>
          ))}
        </div>
      )}

      {tab === "settings" && <PropertySettingsForm values={values} busy={busy} readOnly={!canUpdate} />}

      {tab === "activity" && (
        <section className="raised rounded-4xl p-6">
          <h2 className="sec-title">Riwayat aktivitas</h2>
          {logs.length === 0 ? (
            <p className="mt-3 text-sm text-stone-500">Belum ada aktivitas tercatat.</p>
          ) : (
            <ul className="mt-4 divide-y divide-stone-100">
              {logs.map((log) => (
                <li key={log.id} className="py-3">
                  <p className="text-sm font-medium">{log.description ?? log.action}</p>
                  <p className="text-xs text-stone-500">
                    {log.user?.name ?? "Sistem"}, {new Date(log.createdAt).toLocaleString("id-ID")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!["overview", "settings", "activity"].includes(tab) && (
        <section className="raised rounded-4xl p-12 text-center text-sm text-stone-500">
          Modul ini belum tersedia.
        </section>
      )}
    </div>
  );
}