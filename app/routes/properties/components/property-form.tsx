import type { ReactNode } from "react";
import { Form, Link } from "react-router";
import { Button, Field, Input, Select, Textarea } from "../../../components/ui";

export function Section({ title, description, children }: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="raised grid gap-6 rounded-4xl p-6 lg:grid-cols-[16rem_1fr] lg:p-8">
      <div>
        <h2 className="sec-title">{title}</h2>
        <p className="mt-1 text-sm text-stone-500">{description}</p>
      </div>
      <div className="grid content-start gap-4 md:grid-cols-2">{children}</div>
    </section>
  );
}

interface PropertyFormProps {
  mode: "create" | "edit";
  defaultValues?: {
    code?: string;
    name?: string;
    address?: string | null;
    city?: string | null;
    province?: string | null;
    postalCode?: string | null;
    status?: "active" | "inactive";
  };
  cancelTo: string;
  busy?: boolean;
  children?: ReactNode;
}

export function PropertyForm({ mode, defaultValues: v, cancelTo, busy = false, children }: PropertyFormProps) {
  return (
    <Form method="post" className="space-y-4">
      <input type="hidden" name="intent" value={mode === "create" ? "create" : "update"} />

      <Section title="Identitas" description="Kode dan nama yang dipakai di seluruh sistem.">
        <Field label="Kode properti" required hint="Huruf, angka, - atau _">
          <Input name="code" defaultValue={v?.code ?? ""} placeholder="KOST-JKT-01" required />
        </Field>
        <Field label="Nama properti" required>
          <Input name="name" defaultValue={v?.name ?? ""} placeholder="Kost Harmoni Kemang" required />
        </Field>
        <Field label="Status">
          <Select name="status" defaultValue={v?.status ?? "active"}>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </Select>
        </Field>
      </Section>

      <Section title="Lokasi" description="Alamat properti untuk pencarian dan dokumen.">
        <Field label="Alamat lengkap" className="md:col-span-2">
          <Textarea name="address" rows={2} defaultValue={v?.address ?? ""} placeholder="Jl. Kemang Raya No. 10" />
        </Field>
        <Field label="Kota">
          <Input name="city" defaultValue={v?.city ?? ""} placeholder="Jakarta Selatan" />
        </Field>
        <Field label="Provinsi">
          <Input name="province" defaultValue={v?.province ?? ""} placeholder="DKI Jakarta" />
        </Field>
        <Field label="Kode pos">
          <Input name="postalCode" inputMode="numeric" defaultValue={v?.postalCode ?? ""} placeholder="12730" />
        </Field>
      </Section>

      {children}

      <div className="flex flex-wrap justify-end gap-3">
        <Link to={cancelTo} className="soft inline-flex items-center rounded-full px-6 py-2.5 text-sm font-semibold">
          Batal
        </Link>
        <Button type="submit" loading={busy}>
          {mode === "create" ? "Simpan properti" : "Simpan perubahan"}
        </Button>
      </div>
    </Form>
  );
}