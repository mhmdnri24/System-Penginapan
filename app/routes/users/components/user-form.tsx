import { Form, Link } from "react-router";
import { Alert, Button, Field, Input, Select } from "../../../components/ui";
import { Section } from "../../properties/components/property-form";
import type { UserFormOptions, UserRecord } from "../types/user-types";

type Props = {
  options: UserFormOptions;
  defaultValues?: UserRecord;
  cancelTo: string;
  busy: boolean;
};

export function UserForm({ options, defaultValues, cancelTo, busy }: Props) {
  const user = defaultValues?.user;
  return (
    <Form method="post" className="space-y-4">
      {!defaultValues && options.roles.length === 0 && (
        <Alert tone="danger" title="Belum ada role selain Owner. Buat role terlebih dahulu." />
      )}
      <Section title="Informasi pengguna" description="Identitas akun yang digunakan untuk masuk ke sistem.">
        <Field label="Nama lengkap" required>
          <Input name="name" defaultValue={user?.name ?? ""} minLength={2} required placeholder="Nama lengkap" />
        </Field>
        <Field label="Email" required>
          <Input name="email" type="email" defaultValue={user?.email ?? ""} required disabled={Boolean(defaultValues)} placeholder="nama@email.com" />
        </Field>
        {!defaultValues && (
          <Field label="Password awal" hint="Wajib minimal 8 karakter untuk akun baru. Jika email sudah terdaftar, password tidak diubah.">
            <Input name="password" type="password" minLength={8} placeholder="Minimal 8 karakter" autoComplete="new-password" />
          </Field>
        )}
        <Field label="Nomor telepon">
          <Input name="phone" defaultValue={user?.phone ?? ""} placeholder="08xxxxxxxxxx" />
        </Field>
        {!defaultValues && (
          <Field label="Role organisasi" required>
            <Select name="roleId" defaultValue="" required>
              <option value="">Pilih role</option>
              {options.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
            </Select>
          </Field>
        )}
      </Section>
      <div className="flex flex-wrap justify-end gap-3">
        <Link to={cancelTo} className="soft inline-flex items-center rounded-full px-6 py-2.5 text-sm font-semibold">Batal</Link>
        <Button type="submit" loading={busy} disabled={!defaultValues && options.roles.length === 0}>
          {defaultValues ? "Simpan perubahan" : "Tambah pengguna"}
        </Button>
      </div>
    </Form>
  );
}
