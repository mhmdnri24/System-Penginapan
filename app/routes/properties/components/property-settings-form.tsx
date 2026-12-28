import { Form } from "react-router";
import { Button, Field, Input, Select } from "../../../components/ui";
import { Section } from "./property-form";

interface Values {
  timezone: string;
  gracePeriodDays: number;
  autoSuspendAccess: boolean;
  invoiceGenerationDay: number;
  defaultDueDay: number;
  billingAnchorDay: number;
  invoiceGenerationOffsetDays: number;
  defaultDueOffsetDays: number;
  prorataMethod: string;
  shortStayPricingMode: string;
  minimumChargeDays: number;
  shortStayMarkupPercent: string;
  shortStayMaxDays: number;
  roundingMode: string;
  lateFeeType: string;
  lateFeeValue: string;
}

type Props = { values: Values; busy?: boolean; embedded?: boolean; readOnly?: boolean };

const zones = [
  ["Asia/Jakarta", "WIB (Jakarta)"],
  ["Asia/Makassar", "WITA (Makassar)"],
  ["Asia/Jayapura", "WIT (Jayapura)"],
];

export function PropertySettingsForm({ values: v, busy, embedded, readOnly }: Props) {
  const num = (name: keyof Values, label: string, min: number, max: number, suffix: string) => (
    <Field label={label}>
      <Input type="number" name={name} min={min} max={max} suffix={suffix} defaultValue={String(v[name])} />
    </Field>
  );

  const select = (name: keyof Values, label: string, options: string[][]) => (
    <Field label={label}>
      <Select name={name} defaultValue={String(v[name])}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>{text}</option>
        ))}
      </Select>
    </Field>
  );

  const sections = (
    <>
      <Section title="Umum" description="Zona waktu dan kontrol akses penghuni.">
        {select("timezone", "Zona waktu",
          zones.some(([z]) => z === v.timezone) ? zones : [...zones, [v.timezone, v.timezone]])}
        {select("autoSuspendAccess", "Blokir akses otomatis", [["false", "Nonaktif"], ["true", "Aktif"]])}
      </Section>

      <Section title="Penagihan" description="Jadwal pembuatan invoice dan jatuh tempo.">
        {num("billingAnchorDay", "Tanggal acuan tagihan", 1, 28, "tgl")}
        {num("invoiceGenerationOffsetDays", "Invoice dibuat sebelum periode", 0, 30, "hari")}
        {num("defaultDueOffsetDays", "Selisih jatuh tempo", -15, 30, "hari")}
        {num("gracePeriodDays", "Masa tenggang", 0, 90, "hari")}
        {num("invoiceGenerationDay", "Tanggal buat invoice (lama)", 1, 31, "tgl")}
        {num("defaultDueDay", "Tanggal jatuh tempo (lama)", 1, 31, "tgl")}
      </Section>

      <Section title="Prorata & denda" description="Perhitungan sewa pendek dan keterlambatan.">
        {select("prorataMethod", "Metode prorata", [
          ["actual_calendar_days", "Jumlah hari kalender"], ["fixed_30_days", "Tetap 30 hari"],
        ])}
        {select("roundingMode", "Pembulatan", [
          ["HALF_UP", "Setengah ke atas"], ["HALF_EVEN", "Setengah ke genap"],
          ["FLOOR", "Selalu ke bawah"], ["CEIL", "Selalu ke atas"],
        ])}
        {select("shortStayPricingMode", "Harga sewa pendek", [
          ["combined", "Gabungan"], ["markup", "Markup"],
          ["minimum_days", "Minimum hari"], ["none", "Tanpa aturan"],
        ])}
        {num("minimumChargeDays", "Minimum hari ditagih", 1, 365, "hari")}
        {num("shortStayMaxDays", "Batas sewa pendek", 1, 60, "hari")}
        <Field label="Markup sewa pendek">
          <Input name="shortStayMarkupPercent" inputMode="decimal" suffix="%" defaultValue={v.shortStayMarkupPercent} />
        </Field>
        {select("lateFeeType", "Jenis denda", [["fixed", "Nominal tetap"], ["percent", "Persentase"]])}
        <Field label="Nilai denda" hint="Rupiah atau persen, sesuai jenis denda">
          <Input name="lateFeeValue" inputMode="decimal" defaultValue={v.lateFeeValue} />
        </Field>
      </Section>
    </>
  );

  if (embedded) return sections;

  return (
    <Form method="post">
      <input type="hidden" name="intent" value="update-settings" />
      <fieldset disabled={readOnly} className="space-y-4">
        {sections}
        {!readOnly && (
          <div className="flex justify-end">
            <Button type="submit" loading={busy}>Simpan pengaturan</Button>
          </div>
        )}
      </fieldset>
    </Form>
  );
}