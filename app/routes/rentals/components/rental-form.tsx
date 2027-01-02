import { useState } from "react";
import { Form, Link } from "react-router";
import { Alert, Button, Field, Input, Select } from "../../../components/ui";
import { Section } from "../../properties/components/property-form";

type Options = {
  properties: { id: string; code: string; name: string }[];
  rooms: { id: string; code: string; name: string | null; monthlyPrice: number; depositAmount: number; capacity: number; propertyId: string; propertyName: string; buildingName: string; roomTypeName: string }[];
  residents: { id: string; residentCode: string; fullName: string; phone: string | null }[];
};
type Values = {
  rentalCode: string; propertyId: string; roomId: string; startDate: string; endDate: string | null;
  rentalPrice: number; depositAmount: number; notes: string | null; resident: { id: string } | null;
};
type Props = { options: Options; value?: Values; busy: boolean; cancelTo: string };

export function RentalForm({ options, value, busy, cancelTo }: Props) {
  const [propertyId, setPropertyId] = useState(value?.propertyId ?? "");
  const [roomId, setRoomId] = useState(value?.roomId ?? "");
  const availableRooms = options.rooms.filter((room) => room.propertyId === propertyId);
  return (
    <Form method="post" className="space-y-4">
      {(!options.properties.length || !options.rooms.length || !options.residents.length) && (
        <Alert tone="warning" title="Data master belum lengkap" children="Pastikan properti aktif, kamar aktif, dan penghuni aktif sudah tersedia sebelum membuat sewa." />
      )}
      <Section title="Informasi sewa" description="Tentukan properti, kamar, dan periode kontrak.">
        <Field label="Kode sewa" required><Input name="rentalCode" defaultValue={value?.rentalCode ?? ""} placeholder="RNT-2027-001" required /></Field>
        <Field label="Properti" required>
          <Select name="propertyId" value={propertyId} onChange={(event) => { setPropertyId(event.target.value); setRoomId(""); }} required>
            <option value="">Pilih properti</option>
            {options.properties.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
          </Select>
        </Field>
        <Field label="Kamar" required>
          <Select name="roomId" value={roomId} onChange={(event) => setRoomId(event.target.value)} disabled={!propertyId || !availableRooms.length} required>
            <option value="">Pilih kamar</option>
            {availableRooms.map((r) => <option key={r.id} value={r.id}>{r.propertyName} · {r.buildingName} · {r.code} ({r.roomTypeName})</option>)}
          </Select>
        </Field>
        <Field label="Penghuni utama" required>
          <Select name="residentId" defaultValue={value?.resident?.id ?? ""} required>
            <option value="">Pilih penghuni</option>
            {options.residents.map((r) => <option key={r.id} value={r.id}>{r.residentCode} · {r.fullName}{r.phone ? ` · ${r.phone}` : ""}</option>)}
          </Select>
        </Field>
        <Field label="Tanggal mulai" required><Input name="startDate" type="date" defaultValue={value?.startDate ?? ""} required /></Field>
        <Field label="Tanggal akhir" hint="Kosongkan jika kontrak tidak memiliki tanggal akhir"><Input name="endDate" type="date" defaultValue={value?.endDate ?? ""} /></Field>
      </Section>
      <Section title="Nilai kontrak" description="Harga dan deposit disimpan sebagai snapshot kontrak sewa.">
        <Field label="Harga sewa bulanan" required><Input name="rentalPrice" type="number" min="1" step="0.01" defaultValue={value?.rentalPrice ?? ""} required suffix="IDR" /></Field>
        <Field label="Deposit"><Input name="depositAmount" type="number" min="0" step="0.01" defaultValue={value?.depositAmount ?? 0} suffix="IDR" /></Field>
        <Field label="Catatan"><Input name="notes" defaultValue={value?.notes ?? ""} placeholder="Catatan kontrak (opsional)" /></Field>
      </Section>
      <div className="flex justify-end gap-3">
        <Link to={cancelTo} className="soft inline-flex items-center rounded-full px-6 py-2.5 text-sm font-semibold">Batal</Link>
        <Button type="submit" loading={busy} disabled={!options.properties.length || !options.rooms.length || !options.residents.length}>{value ? "Simpan perubahan" : "Simpan sebagai draft"}</Button>
      </div>
    </Form>
  );
}
