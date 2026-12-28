import { useState } from "react";
import type { Route } from "./+types/komponen";
import { requirePermission } from "../lib/auth.server";
import { Icon } from "../components/icon";
import { PageHeader } from "../components/page-header";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Dropdown,
  EmptyState,
  Field,
  Input,
  Modal,
  Progress,
  Radio,
  SectionTitle,
  Select,
  Skeleton,
  Spinner,
  StatCard,
  Switch,
  Tabs,
  Textarea,
  useToast,
  type BadgeTone,
  type Column,
} from "../components/ui";
import { icons } from "../lib/icons";

export function meta(_: Route.MetaArgs) {
  return [{ title: "Komponen UI · Admin Penginapan" }];
}

/* ---------- Data contoh ---------- */
type Status = "Confirmed" | "Pending" | "Check-in" | "Check-out";
type Reservasi = { id: number; tamu: string; kamar: string; tanggal: string; status: Status };

const names = ["Siti Rahma", "Budi Santoso", "Dewi Lestari", "Andi Pratama", "Rina Wulandari", "Agus Salim"];
const statuses: Status[] = ["Confirmed", "Pending", "Check-in", "Check-out"];
const statusTone: Record<Status, BadgeTone> = {
  Confirmed: "mint",
  Pending: "cream",
  "Check-in": "brand",
  "Check-out": "blush",
};

const rows: Reservasi[] = Array.from({ length: 23 }, (_, i) => ({
  id: i + 1,
  tamu: names[i % names.length],
  kamar: `${101 + i} · ${i % 3 === 0 ? "Suite" : i % 2 ? "Deluxe" : "Standard"}`,
  tanggal: `${11 + (i % 10)} – ${13 + (i % 10)} Des 2026`,
  status: statuses[i % 4],
}));

export async function loader({ request }: Route.LoaderArgs) {
  await requirePermission(request, "dashboard.view");
  return null;
}

export default function Komponen() {
  const toast = useToast();
  const [tab, setTab] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [notice, setNotice] = useState(true);
  const [tableLoading, setTableLoading] = useState(false);

  const filtered = tab === "all" ? rows : rows.filter((r) => r.status === tab);

  const columns: Column<Reservasi>[] = [
    {
      key: "tamu",
      header: "Tamu",
      cell: (r) => (
        <div className="flex items-center gap-3">
          <Avatar name={r.tamu} size="sm" />
          <span className="font-semibold">{r.tamu}</span>
        </div>
      ),
    },
    { key: "kamar", header: "Kamar" },
    { key: "tanggal", header: "Tanggal" },
    {
      key: "status",
      header: "Status",
      cell: (r) => <Badge tone={statusTone[r.status]}>{r.status}</Badge>,
    },
    {
      key: "aksi",
      header: "Aksi",
      align: "right",
      cell: (r) => (
        <Dropdown
          ariaLabel={`Aksi untuk ${r.tamu}`}
          triggerClassName="soft grid h-8 w-8 place-items-center rounded-lg text-brand"
          trigger={<Icon d={icons.dots} strokeWidth={3} />}
          items={[
            { label: "Lihat detail", icon: icons.eye, onClick: () => toast.info("Detail", r.tamu) },
            { label: "Edit", icon: icons.edit },
            { divider: true },
            {
              label: "Hapus",
              icon: icons.trash,
              tone: "danger",
              onClick: () => toast.error("Dihapus", `Reservasi ${r.tamu} dihapus.`),
            },
          ]}
        />
      ),
    },
  ];

  function reloadTable() {
    setTableLoading(true);
    setTimeout(() => setTableLoading(false), 1500);
  }

  function handleConfirm() {
    setConfirmLoading(true);
    setTimeout(() => {
      setConfirmLoading(false);
      setConfirmOpen(false);
      toast.success("Berhasil", "Reservasi sudah dikonfirmasi.");
    }, 1000);
  }

  return (
    <>
      <PageHeader
        title="Komponen UI"
        description="Katalog komponen reusable untuk admin sistem penginapan."
        actions={
          <Button icon={<Icon strokeWidth={3} d={icons.plus} />} onClick={() => setModalOpen(true)}>
            Reservasi Baru
          </Button>
        }
      />

      {notice && (
        <Alert tone="warning" title="Kamar 204 perlu perbaikan AC" onClose={() => setNotice(false)}>
          Status kamar diubah ke "Maintenance" sampai teknisi selesai.
        </Alert>
      )}

      {/* Stat cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Check-in Hari Ini" value={12} icon={icons.calendarCheck} note="+3 dari kemarin" />
        <StatCard label="Check-out Hari Ini" value={8} icon={icons.calendar} note="3 belum selesai" noteTone="cream" />
        <StatCard label="Okupansi" value="75%" icon={icons.sparkle} progress={75} />
        <StatCard label="Pendapatan" value="Rp 8.450.000" icon={icons.mail} note="+12% minggu ini" />
      </section>

      {/* Buttons & Feedback */}
      <section className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-6">
          <SectionTitle>Buttons</SectionTitle>
          <div className="flex flex-wrap gap-3">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button disabled>Disabled</Button>
            <Button loading>Loading</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm">Small</Button>
            <Button size="md">Medium</Button>
            <Button size="lg">Large</Button>
          </div>

          <SectionTitle>Badges & Avatars</SectionTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">New</Badge>
            <Badge tone="mint">Popular</Badge>
            <Badge tone="peach">Beta</Badge>
            <Badge tone="cream" dot>Pending</Badge>
            <Badge tone="blush">Dibatalkan</Badge>
            <Badge tone="neutral">Draft</Badge>
          </div>
          <div className="flex gap-2">
            <Avatar name="Siti Rahma" size="lg" />
            <Avatar name="Budi Santoso" size="lg" />
            <Avatar name="Dewi Lestari" size="lg" />
          </div>
        </Card>

        <Card className="space-y-6">
          <SectionTitle>Feedback</SectionTitle>
          <div className="flex flex-wrap gap-3">
            <Button variant="ghost" onClick={() => toast.success("Berhasil", "Perubahan sudah disimpan.")}>
              Toast Success
            </Button>
            <Button variant="ghost" onClick={() => toast.info("Info", "Ada pembaruan tersedia.")}>
              Toast Info
            </Button>
            <Button variant="ghost" onClick={() => toast.warning("Perhatian", "Stok handuk menipis.")}>
              Toast Warning
            </Button>
            <Button variant="ghost" onClick={() => toast.error("Gagal", "Koneksi ke server terputus.")}>
              Toast Error
            </Button>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setModalOpen(true)}>Buka Modal</Button>
            <Button variant="secondary" onClick={() => setConfirmOpen(true)}>Buka Konfirmasi</Button>
          </div>

          <Alert tone="success" title="Pembayaran diterima">Reservasi #INV-0481 lunas.</Alert>
          <Alert tone="danger" title="Pembayaran gagal">Silakan coba metode lain.</Alert>

          <Progress label="Progress Bar" value={75} />

          <div className="flex items-center gap-6">
            <Spinner />
            <div className="flex-1 space-y-2">
              <Skeleton />
              <Skeleton className="w-4/5" />
              <Skeleton className="w-3/5" />
            </div>
          </div>
        </Card>
      </section>

      {/* Form controls */}
      <Card className="space-y-6">
        <SectionTitle>Form Controls</SectionTitle>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          <Field label="Email" htmlFor="email">
            <Input id="email" icon={icons.mail} placeholder="Email address" />
          </Field>
          <Field label="Nama" htmlFor="nama">
            <Input id="nama" icon={icons.user} placeholder="Your name" />
          </Field>
          <Field label="Telepon" error="Nomor telepon tidak valid">
            <Input icon={icons.phone} status="error" defaultValue="08xx" />
          </Field>
          <Field label="Kode Voucher" hint="Voucher valid">
            <Input status="success" defaultValue="HEMAT10" />
          </Field>
          <Field label="Tipe Kamar">
            <Select defaultValue="">
              <option value="" disabled>Pilih tipe kamar</option>
              <option>Standard</option>
              <option>Deluxe</option>
              <option>Suite</option>
            </Select>
          </Field>
          <Field label="Catatan" className="md:col-span-2 lg:col-span-3">
            <Textarea rows={2} placeholder="Permintaan khusus tamu..." />
          </Field>
        </div>

        <div className="grid gap-6 sm:grid-cols-3">
          <div className="space-y-3">
            <p className="sub">Checkbox</p>
            <Checkbox label="Checked" defaultChecked />
            <br />
            <Checkbox label="Unchecked" />
          </div>
          <div className="space-y-3">
            <p className="sub">Radio</p>
            <Radio name="demo" label="Selected" defaultChecked />
            <br />
            <Radio name="demo" label="Unselected" />
          </div>
          <div className="space-y-3">
            <p className="sub">Switch</p>
            <Switch label="On" defaultChecked />
            <br />
            <Switch label="Off" />
          </div>
        </div>
      </Card>

      {/* Data table */}
      <Card className="space-y-4">
        <SectionTitle
          action={
            <Button size="sm" variant="ghost" onClick={reloadTable}>
              Muat ulang
            </Button>
          }
        >
          Reservasi
        </SectionTitle>

        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "all", label: "Semua", count: rows.length },
            { value: "Check-in", label: "Check-in" },
            { value: "Check-out", label: "Check-out" },
          ]}
        />

        <DataTable
          key={tab}
          columns={columns}
          data={filtered}
          getRowId={(r) => r.id}
          loading={tableLoading}
          pageSize={5}
          itemLabel="reservasi"
        />
      </Card>

      {/* Empty state */}
      <Card variant="soft">
        <EmptyState
          title="No Results Found"
          description="Try a different keyword or adjust your filters."
          action={<Button className="rounded-full" onClick={() => setTab("all")}>Clear Filters</Button>}
        />
      </Card>

      {/* Modal form */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Reservasi Baru"
        description="Isi data tamu dan pilih kamar."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button
              onClick={() => {
                setModalOpen(false);
                toast.success("Tersimpan", "Reservasi baru ditambahkan.");
              }}
            >
              Simpan
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Nama Tamu" required>
            <Input icon={icons.user} placeholder="Nama lengkap" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Check-in" required><Input type="date" /></Field>
            <Field label="Check-out" required><Input type="date" /></Field>
          </div>
          <Field label="Tipe Kamar">
            <Select defaultValue="Standard">
              <option>Standard</option>
              <option>Deluxe</option>
              <option>Suite</option>
            </Select>
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirm}
        loading={confirmLoading}
        title="Confirm Booking?"
        description="Do you want to proceed with your reservation?"
        confirmText="Confirm"
        cancelText="Cancel"
      />
    </>
  );
}
