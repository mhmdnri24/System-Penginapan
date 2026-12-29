import { Form, Link } from "react-router";
import { Button, Field, Input, Select } from "../../../components/ui";
import { Section } from "../../properties/components/property-form";
import { RESIDENT_STATUS, type ResidentRecord } from "../types/resident-types";

type Props = { defaultValues?: ResidentRecord; cancelTo: string; busy: boolean };

export function ResidentForm({ defaultValues: v, cancelTo, busy }: Props) {
  return (
    <Form method="post" className="space-y-4">
      <Section title="Identitas" description="Data diri penghuni.">
        <Field label="Kode penghuni" required>
          <Input name="residentCode" defaultValue={v?.residentCode ?? ""} placeholder="PNH-001" required />
        </Field>
        <Field label="Nama lengkap" required>
          <Input name="fullName" defaultValue={v?.fullName ?? ""} required />
        </Field>
        <Field label="NIK" hint="16 digit">
          <Input name="nik" inputMode="numeric" maxLength={16} defaultValue={v?.nik ?? ""} />
        </Field>
        <Field label="Status">
          <Select name="status" defaultValue={v?.status ?? "active"}>
            {Object.entries(RESIDENT_STATUS).map(([value, s]) => (
              <option key={value} value={value}>{s.label}</option>
            ))}
          </Select>
        </Field>
      </Section>

      <Section title="Kontak" description="Kontak penghuni dan kontak darurat.">
        <Field label="Telepon">
          <Input name="phone" type="tel" defaultValue={v?.phone ?? ""} placeholder="081234567890" />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" defaultValue={v?.email ?? ""} />
        </Field>
        <Field label="Nama kontak darurat">
          <Input name="emergencyName" defaultValue={v?.emergencyName ?? ""} />
        </Field>
        <Field label="Telepon darurat">
          <Input name="emergencyPhone" type="tel" defaultValue={v?.emergencyPhone ?? ""} />
        </Field>
      </Section>

      <div className="flex flex-wrap justify-end gap-3">
        <Link to={cancelTo} className="soft inline-flex items-center rounded-full px-6 py-2.5 text-sm font-semibold">
          Batal
        </Link>
        <Button type="submit" loading={busy}>{v ? "Simpan perubahan" : "Simpan penghuni"}</Button>
      </div>
    </Form>
  );
}