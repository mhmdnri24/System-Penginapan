import { Form, Link } from "react-router";
import { Button, Card, Field, Input, Select } from "../../../components/ui";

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
}

export function PropertyForm({ mode, defaultValues, cancelTo, busy = false }: PropertyFormProps) {
  return (
    <Form method="post" className="space-y-6">
      <input type="hidden" name="intent" value={mode === "create" ? "create" : "update"} />
      <Card className="space-y-4">
        <h2 className="font-bold text-brand">Informasi Dasar Properti</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Kode Properti" required>
            <Input
              name="code"
              defaultValue={defaultValues?.code ?? ""}
              placeholder="KOST-JKT-01"
              required
            />
          </Field>
          <Field label="Nama Properti" required>
            <Input
              name="name"
              defaultValue={defaultValues?.name ?? ""}
              placeholder="Kost Harmoni Kemang"
              required
            />
          </Field>
          <Field label="Kota">
            <Input name="city" defaultValue={defaultValues?.city ?? ""} placeholder="Jakarta Selatan" />
          </Field>
          <Field label="Provinsi">
            <Input name="province" defaultValue={defaultValues?.province ?? ""} placeholder="DKI Jakarta" />
          </Field>
          <Field label="Kode Pos">
            <Input name="postalCode" defaultValue={defaultValues?.postalCode ?? ""} placeholder="12730" />
          </Field>
          <Field label="Status">
            <Select name="status" defaultValue={defaultValues?.status ?? "active"}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
        </div>
        <Field label="Alamat Lengkap">
          <Input
            name="address"
            defaultValue={defaultValues?.address ?? ""}
            placeholder="Jl. Kemang Raya No. 10"
          />
        </Field>
        <div className="flex items-center gap-3 pt-2">
          <Button type="submit" loading={busy}>
            {mode === "create" ? "Simpan Properti" : "Simpan Perubahan"}
          </Button>
          <Link to={cancelTo}>
            <Button type="button" variant="secondary">
              Batal
            </Button>
          </Link>
        </div>
      </Card>
    </Form>
  );
}