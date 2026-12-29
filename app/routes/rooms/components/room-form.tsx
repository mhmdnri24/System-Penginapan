import { useState } from "react";
import { Form, Link } from "react-router";
import { Alert, Button, Field, Input, Select } from "../../../components/ui";
import { Section } from "../../properties/components/property-form";
import { ROOM_STATUS, type RoomFormOptions, type RoomRecord } from "../types/room-types";

type Props = {
  options: RoomFormOptions;
  defaultValues?: RoomRecord;
  cancelTo: string;
  busy: boolean;
};

export function RoomForm({ options, defaultValues: v, cancelTo, busy }: Props) {
  const [floorId, setFloorId] = useState(v?.floorId ?? "");
  const propertyId = options.floors.find((f) => f.id === floorId)?.propertyId;
  const types = options.roomTypes.filter((t) => t.propertyId === propertyId);
  const properties = [...new Map(options.floors.map((f) => [f.propertyId, f.propertyName]))];

  return (
    <Form method="post" className="space-y-4">
      {(!options.floors.length || !options.roomTypes.length) && (
        <Alert tone="danger" title="Buat gedung, lantai, dan tipe kamar terlebih dahulu." />
      )}

      <Section title="Identitas" description="Lokasi dan tipe kamar.">
        <Field label="Lantai" required>
          <Select name="floorId" value={floorId} onChange={(e) => setFloorId(e.target.value)} required>
            <option value="">Pilih lantai</option>
            {properties.map(([id, name]) => (
              <optgroup key={id} label={name}>
                {options.floors.filter((f) => f.propertyId === id).map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label="Tipe kamar" required>
          <Select key={propertyId ?? "none"} name="roomTypeId" defaultValue={v?.roomTypeId ?? ""}
            disabled={!propertyId} required>
            <option value="">{propertyId ? "Pilih tipe" : "Pilih lantai dulu"}</option>
            {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        <Field label="Kode kamar" required hint="Unik per lantai">
          <Input name="code" defaultValue={v?.code ?? ""} placeholder="A-101" required />
        </Field>
        <Field label="Nama kamar">
          <Input name="name" defaultValue={v?.name ?? ""} placeholder="Kamar Melati" />
        </Field>
      </Section>

      <Section title="Harga & kapasitas" description="Dipakai saat membuat sewa dan tagihan.">
        <Field label="Harga bulanan" required>
          <Input name="monthlyPrice" type="number" min={0} defaultValue={v?.monthlyPrice ?? 0} suffix="IDR" required />
        </Field>
        <Field label="Deposit">
          <Input name="depositAmount" type="number" min={0} defaultValue={v?.depositAmount ?? 0} suffix="IDR" />
        </Field>
        <Field label="Kapasitas" required>
          <Input name="capacity" type="number" min={1} max={50} defaultValue={v?.capacity ?? 1} suffix="orang" required />
        </Field>
        <Field label="Status">
          <Select name="status" defaultValue={v?.status ?? "active"}>
            {Object.entries(ROOM_STATUS).map(([value, s]) => (
              <option key={value} value={value}>{s.label}</option>
            ))}
          </Select>
        </Field>
      </Section>

      <div className="flex flex-wrap justify-end gap-3">
        <Link to={cancelTo} className="soft inline-flex items-center rounded-full px-6 py-2.5 text-sm font-semibold">
          Batal
        </Link>
        <Button type="submit" loading={busy}>{v ? "Simpan perubahan" : "Simpan kamar"}</Button>
      </div>
    </Form>
  );
}