import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, useSearchParams } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert, Badge, Button, Card } from "../../components/ui";
import { requirePermission } from "../../lib/auth.server";
import { activateRental, cancelDraftRental, getRentalActivity, getRentalById, terminateRental } from "./services/rental-service.server";
import { rentalActor, rentalErrorResponse } from "./rental-helpers";
import { revokeActiveRentalSmartLockAccess } from "./services/rental-smart-lock-termination.server";

export async function loader({ request, params }: { request: Request; params: { rentalId?: string } }) {
  const auth = await requirePermission(request, "rentals.view");
  const actor = rentalActor(request, auth);
  const [rental, activity] = await Promise.all([getRentalById(actor, params.rentalId!), getRentalActivity(actor, params.rentalId!)]);
  return { rental, activity };
}
export async function action({ request, params }: { request: Request; params: { rentalId?: string } }) {
  const form = await request.formData();
  const intent = form.get("intent");
  const auth = await requirePermission(request, intent === "terminate" ? "rentals.terminate" : "rentals.update");
  try {
    const actor = rentalActor(request, auth);
    if (intent === "cancel") {
      await cancelDraftRental(actor, params.rentalId!);
      return redirect(`/reservasi/${params.rentalId}`);
    }
    if (intent === "terminate") {
      if (auth.permissions.includes("smart_lock.manage")) {
        await revokeActiveRentalSmartLockAccess(actor, params.rentalId!);
      }
      const result = await terminateRental(actor, params.rentalId!, {
        effectiveDate: form.get("effectiveDate"),
        reason: form.get("reason"),
      });
      const query = new URLSearchParams({ terminated: "1" });
      if (result.finalInvoiceNumber) query.set("finalInvoice", result.finalInvoiceNumber);
      return redirect(`/reservasi/${params.rentalId}?${query.toString()}`);
    }
    const result = await activateRental(actor, params.rentalId!);
    return redirect(`/reservasi/${params.rentalId}?activated=${encodeURIComponent(result.invoiceNumber)}`);
  } catch (error) { return rentalErrorResponse(error); }
}
const money = (v: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v);
export default function RentalDetailRoute() {
  const { rental, activity } = useLoaderData<typeof loader>();
  const result = useActionData<{ message?: string }>();
  const busy = useNavigation().state !== "idle";
  const [searchParams] = useSearchParams();
  const activated = searchParams.get("activated");
  const terminated = searchParams.get("terminated") === "1";
  const finalInvoice = searchParams.get("finalInvoice");
  return <div className="space-y-6">
    <PageHeader title={rental.rentalCode} description={`${rental.propertyName} · ${rental.roomCode} · ${rental.resident?.fullName ?? "Penghuni belum ditentukan"}`}
      actions={<><Link to="/reservasi" className="soft rounded-full px-4 py-2 text-sm font-semibold">Kembali</Link>{rental.status === "draft" && <Link to={`/reservasi/${rental.id}/edit`}><Button variant="secondary">Edit Draft</Button></Link>}</>} />
    {result?.message && <Alert tone="danger" title={result.message} />}
    {activated && <Alert tone="success" title={`Sewa aktif. Invoice ${activated} berhasil dipastikan tersedia.`} />}
    {terminated && <Alert tone="success" title={`Kontrak telah diakhiri.${finalInvoice ? ` Invoice akhir ${finalInvoice} telah dibuat.` : ""} Deposit tetap menunggu proses settlement.`} />}
    <div className="grid gap-4 md:grid-cols-3">
      <Card className="p-5"><p className="sub text-stone-500">Status kontrak</p><div className="mt-2"><Badge tone={rental.status === "active" ? "mint" : "peach"}>{rental.status}</Badge></div></Card>
      <Card className="p-5"><p className="sub text-stone-500">Harga sewa bulanan</p><p className="mt-2 text-xl font-bold">{money(rental.rentalPrice)}</p></Card>
      <Card className="p-5"><p className="sub text-stone-500">Deposit</p><p className="mt-2 text-xl font-bold">{money(rental.depositAmount)}</p></Card>
    </div>
    {rental.status === "draft" && <Card className="flex flex-wrap items-center justify-between gap-4 border border-amber-200 p-5">
      <div><h2 className="font-semibold">Aktifkan kontrak dan terbitkan invoice awal</h2><p className="sub mt-1 text-stone-500">Sistem memeriksa status properti, kamar, penghuni utama, dan kapasitas kamar. Invoice diterbitkan oleh Billing Engine.</p></div>
      <div className="flex flex-wrap gap-2"><Form method="post"><input type="hidden" name="intent" value="cancel" /><Button type="submit" variant="danger" loading={busy}>Batalkan Draft</Button></Form><Form method="post"><Button type="submit" loading={busy}>Aktifkan Sewa</Button></Form></div>
    </Card>}
    {rental.status === "active" && <Card className="p-5"><h2 className="font-semibold">Sewa aktif</h2><p className="sub mt-1 text-stone-500">Invoice awal telah diproses atau dapat dipastikan ulang dengan aktivasi idempoten.</p><Form method="post" className="mt-3"><Button type="submit" variant="secondary" loading={busy}>Pastikan Invoice Awal</Button></Form></Card>}
    {rental.status === "active" && <Card className="border border-rose-200 p-5">
      <h2 className="font-semibold text-rose-700">Akhiri kontrak sewa</h2>
      <p className="sub mt-1 text-stone-600">Terminasi akan menutup kontrak, menghentikan keanggotaan penghuni pada sewa ini, dan membuat tagihan akhir prorata jika periode berjalan belum pernah ditagihkan. Invoice yang sudah terbit tidak diubah otomatis.</p>
      <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
        Sistem akan mencoba mencabut PIN aktif melalui TTLock sebelum menutup kontrak. Lock harus terhubung ke gateway online. Jika pencabutan gagal atau ada akses yang statusnya belum pasti, terminasi dibatalkan dan kontrak tetap aktif. Deposit tetap diselesaikan secara terpisah.
      </div>
      <Form method="post" className="mt-4 grid gap-3 sm:max-w-xl">
        <input type="hidden" name="intent" value="terminate" />
        <label className="grid gap-1 text-sm font-medium">Tanggal efektif terminasi (eksklusif)
          <input type="date" name="effectiveDate" required className="rounded-lg border border-stone-300 px-3 py-2" />
        </label>
        <label className="grid gap-1 text-sm font-medium">Alasan terminasi
          <textarea name="reason" required minLength={5} maxLength={500} rows={3} className="rounded-lg border border-stone-300 px-3 py-2" placeholder="Jelaskan alasan pengakhiran kontrak..." />
        </label>
        <p className="text-xs text-stone-500">Jika periode tagihan berjalan sudah memiliki invoice, sistem akan menolak terminasi agar tagihan lama tidak berubah atau tertagih ganda. Selesaikan penyesuaian tagihan terlebih dahulu.</p>
        <div><Button type="submit" variant="danger" loading={busy}>Konfirmasi Terminasi</Button></div>
      </Form>
    </Card>}
    <Card className="p-5"><h2 className="font-semibold">Informasi kontrak</h2><dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div><dt className="sub text-stone-500">Properti</dt><dd className="mt-1 font-medium">{rental.propertyCode} · {rental.propertyName}</dd></div>
      <div><dt className="sub text-stone-500">Gedung / Kamar</dt><dd className="mt-1 font-medium">{rental.buildingName} · {rental.roomCode}</dd></div>
      <div><dt className="sub text-stone-500">Tipe kamar</dt><dd className="mt-1 font-medium">{rental.roomTypeName}</dd></div>
      <div><dt className="sub text-stone-500">Mulai</dt><dd className="mt-1 font-medium">{rental.startDate}</dd></div>
      <div><dt className="sub text-stone-500">Akhir</dt><dd className="mt-1 font-medium">{rental.endDate ?? "Tidak ditentukan"}</dd></div>
      <div><dt className="sub text-stone-500">Catatan</dt><dd className="mt-1 font-medium">{rental.notes || "—"}</dd></div>
    </dl></Card>
    <Card className="overflow-hidden"><div className="border-b border-stone-200 p-5"><h2 className="font-semibold">Invoice Sewa</h2><p className="sub mt-1 text-stone-500">Invoice terkait rental ini.</p></div>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-stone-50 text-left text-xs uppercase text-stone-500"><tr><th className="px-5 py-3">Nomor</th><th className="px-5 py-3">Jenis</th><th className="px-5 py-3">Jatuh tempo</th><th className="px-5 py-3 text-right">Total</th><th className="px-5 py-3">Status</th></tr></thead><tbody className="divide-y divide-stone-100">
      {rental.invoices.map((invoice) => <tr key={invoice.id}><td className="px-5 py-3"><Link className="font-semibold text-brand" to={`/tagihan/${invoice.id}`}>{invoice.invoiceNumber}</Link></td><td className="px-5 py-3">{invoice.invoiceType}</td><td className="px-5 py-3">{invoice.dueDate}</td><td className="px-5 py-3 text-right">{money(invoice.totalAmount)}</td><td className="px-5 py-3">{invoice.status}</td></tr>)}
      {!rental.invoices.length && <tr><td colSpan={5} className="px-5 py-8 text-center text-stone-500">Belum ada invoice. Aktifkan sewa untuk membuat invoice awal.</td></tr>}
      </tbody></table></div>
    </Card>
    <Card className="p-5"><h2 className="font-semibold">Riwayat aktivitas</h2><div className="mt-4 space-y-3">{activity.map((item) => <div key={item.id} className="flex flex-wrap justify-between gap-2 border-b border-stone-100 pb-3 text-sm"><div><p className="font-medium">{item.description}</p><p className="sub text-stone-500">{item.user?.name ?? "Sistem"} · {item.action}</p></div><time className="text-xs text-stone-500">{new Date(item.createdAt).toLocaleString("id-ID")}</time></div>)}{!activity.length && <p className="sub text-stone-500">Belum ada aktivitas.</p>}</div></Card>
  </div>;
}
