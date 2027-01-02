import { useState } from "react";
import { Form, Link } from "react-router";
import { Alert, Button, Field, Input, Select } from "../../../components/ui";
import { Section } from "../../properties/components/property-form";
import { calculateRoomAvailability, type RoomOccupancyPeriod } from "../services/rental-room-availability";

type Options = {
  properties: { id: string; code: string; name: string }[];
  rooms: {
    id: string; code: string; name: string | null; monthlyPrice: number; depositAmount: number; capacity: number;
    propertyId: string; propertyName: string; buildingName: string; roomTypeName: string;
    occupancyPeriods: RoomOccupancyPeriod[];
  }[];
  residents: { id: string; residentCode: string; fullName: string; phone: string | null }[];
};
type Values = {
  rentalCode: string; propertyId: string; roomId: string; startDate: string; endDate: string | null;
  depositAmount: number; notes: string | null; resident: { id: string } | null;
};
type Props = { options: Options; value?: Values; busy: boolean; cancelTo: string };

export function RentalForm({ options, value, busy, cancelTo }: Props) {
  const [propertyId, setPropertyId] = useState(value?.propertyId ?? "");
  const [roomId, setRoomId] = useState(value?.roomId ?? "");
  const [startDate, setStartDate] = useState(value?.startDate ?? "");
  const [endDate, setEndDate] = useState(value?.endDate ?? "");
  const availableRooms = options.rooms.filter((room) => room.propertyId === propertyId);
  const selectedRoom = availableRooms.find((room) => room.id === roomId);
  const invalidDateRange = Boolean(startDate && endDate && endDate <= startDate);
  const roomAvailability = selectedRoom && !invalidDateRange
    ? calculateRoomAvailability(selectedRoom.occupancyPeriods, startDate, endDate, selectedRoom.capacity)
    : null;

  return (
    <Form method="post" className="space-y-4">
      {(!options.properties.length || !options.rooms.length || !options.residents.length) && (
        <Alert tone="warning" title="Data master belum lengkap" children="Pastikan properti aktif, kamar aktif, dan penghuni aktif sudah tersedia sebelum membuat sewa." />
      )}
      <Section title="Informasi sewa" description="Tentukan properti, kamar, dan periode kontrak. Ketersediaan dihitung dari kontrak aktif pada tanggal yang dipilih. Draft belum mengunci kapasitas; validasi final dilakukan saat aktivasi.">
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
            {availableRooms.map((r) => {
              const availability = startDate && !invalidDateRange
                ? calculateRoomAvailability(r.occupancyPeriods, startDate, endDate, r.capacity)
                : null;
              const suffix = availability
                ? ` · tersedia ${availability.remainingCapacity}/${availability.capacity}`
                : ` · kapasitas ${r.capacity}`;
              return <option key={r.id} value={r.id}>{r.propertyName} · {r.buildingName} · {r.code} ({r.roomTypeName}){suffix}</option>;
            })}
          </Select>
        </Field>
        {selectedRoom && roomAvailability && (
          <div className={`rounded-xl border p-3 text-sm ${roomAvailability.available ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
            <p className="font-semibold">{roomAvailability.available ? "Kapasitas tersedia" : "Kapasitas kamar penuh"}</p>
            <p className="mt-1">Okupansi puncak {roomAvailability.occupiedResidents} dari {roomAvailability.capacity} tempat tidur; tersisa {roomAvailability.remainingCapacity}.</p>
          </div>
        )}
        {invalidDateRange && <Alert tone="danger" title="Tanggal akhir harus setelah tanggal mulai." />}
        <Field label="Penghuni utama" required>
          <Select name="residentId" defaultValue={value?.resident?.id ?? ""} required>
            <option value="">Pilih penghuni</option>
            {options.residents.map((r) => <option key={r.id} value={r.id}>{r.residentCode} · {r.fullName}{r.phone ? ` · ${r.phone}` : ""}</option>)}
          </Select>
        </Field>
        <Field label="Tanggal mulai" required><Input name="startDate" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required /></Field>
        <Field label="Tanggal akhir" hint="Kosongkan untuk kontrak tanpa batas akhir. Tanggal akhir tidak termasuk hari sewa."><Input name="endDate" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></Field>
      </Section>
      <Section title="Nilai kontrak" description="Harga dan deposit disimpan sebagai snapshot kontrak sewa.">
        <Field label="Harga sewa bulanan" required hint="Otomatis mengikuti harga bulanan pada master kamar yang dipilih. Ubah harga melalui menu Kamar.">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900">
            {selectedRoom
              ? new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(selectedRoom.monthlyPrice)
              : "Pilih kamar terlebih dahulu"}
          </div>
        </Field>
        <Field label="Deposit"><Input name="depositAmount" type="number" min="0" step="0.01" defaultValue={value?.depositAmount ?? 0} suffix="IDR" /></Field>
        <Field label="Catatan"><Input name="notes" defaultValue={value?.notes ?? ""} placeholder="Catatan kontrak (opsional)" /></Field>
      </Section>
      <div className="flex justify-end gap-3">
        <Link to={cancelTo} className="soft inline-flex items-center rounded-full px-6 py-2.5 text-sm font-semibold">Batal</Link>
        <Button type="submit" loading={busy} disabled={!options.properties.length || !options.rooms.length || !options.residents.length || invalidDateRange}>{value ? "Simpan perubahan" : "Simpan sebagai draft"}</Button>
      </div>
    </Form>
  );
}
