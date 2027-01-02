import { data, Form, redirect, useActionData } from "react-router";
import { PageHeader } from "../components/page-header";
import { Badge, Button, Card } from "../components/ui";
import { requirePermission, requireAnyPermission } from "../lib/auth.server";
import { recordRentalDepositReceipt, voidRentalDepositReceipt, submitRentalDepositSettlement, decideRentalDepositSettlement, completeRentalDepositSettlement, listRentalDepositSettlements } from "./rentals/services/rental-deposit-settlement.server";
import type { Route } from "./+types/deposit-settlement";

const methods = [
  ["cash", "Tunai"], ["bank_transfer", "Transfer bank"], ["virtual_account", "Virtual account"],
  ["ewallet", "E-wallet"], ["qris", "QRIS"], ["other", "Lainnya"],
] as const;
const methodLabel = Object.fromEntries(methods) as Record<string, string>;
function money(value: string | number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value));
}
export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requireAnyPermission(request, ["deposits.view", "deposits.manage", "deposits.approve"]);
  return {
    rentals: await listRentalDepositSettlements(auth.organization.id),
    canManage: auth.permissions.includes("deposits.manage"),
    canApprove: auth.permissions.includes("deposits.approve"),
    currentUserId: auth.user.id,
    receivedAtDefault: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const userAgent = request.headers.get("user-agent");
  try {
    if (intent === "receipt") {
      const auth = await requirePermission(request, "deposits.manage");
      await recordRentalDepositReceipt({
        organizationId: auth.organization.id, rentalId: String(form.get("rentalId") ?? ""),
        recordedById: auth.user.id, amount: String(form.get("amount") ?? ""),
        method: String(form.get("method") ?? ""), referenceNumber: String(form.get("referenceNumber") ?? ""),
        receivedAt: String(form.get("receivedAt") ?? ""), notes: String(form.get("notes") ?? ""),
        idempotencyKey: String(form.get("idempotencyKey") ?? ""), ipAddress, userAgent,
      });
    } else if (intent === "void_receipt") {
      const auth = await requirePermission(request, "deposits.manage");
      await voidRentalDepositReceipt({
        organizationId: auth.organization.id, rentalId: String(form.get("rentalId") ?? ""),
        receiptId: String(form.get("receiptId") ?? ""), voidedById: auth.user.id,
        reason: String(form.get("reason") ?? ""), ipAddress, userAgent,
      });
    } else if (intent === "submit") {
      const auth = await requirePermission(request, "deposits.manage");
      const amounts = form.getAll("deductionAmount").map((value) => String(value).trim());
      const categories = form.getAll("deductionCategory").map((value) => String(value));
      const descriptions = form.getAll("deductionDescription").map((value) => String(value));
      const deductions = amounts.flatMap((amount, index) => amount ? [{
        category: categories[index] ?? "other",
        description: descriptions[index] ?? "",
        amount,
      }] : []);
      await submitRentalDepositSettlement({
        organizationId: auth.organization.id, rentalId: String(form.get("rentalId") ?? ""),
        requestedById: auth.user.id, deductions, notes: String(form.get("notes") ?? ""), ipAddress, userAgent,
      });
    } else if (intent === "approve" || intent === "reject") {
      const auth = await requirePermission(request, "deposits.approve");
      await decideRentalDepositSettlement({
        organizationId: auth.organization.id, settlementId: String(form.get("settlementId") ?? ""),
        approverId: auth.user.id, decision: intent,
        reason: String(form.get("reason") ?? ""), ipAddress, userAgent,
      });
    } else if (intent === "paid") {
      const auth = await requirePermission(request, "deposits.manage");
      await completeRentalDepositSettlement({
        organizationId: auth.organization.id, settlementId: String(form.get("settlementId") ?? ""),
        paidById: auth.user.id, method: String(form.get("method") ?? "") || undefined,
        reference: String(form.get("reference") ?? ""), ipAddress, userAgent,
      });
    } else {
      return data({ error: "Aksi deposit tidak dikenal." }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof Response) return error;
    return data({ error: error instanceof Error ? error.message : "Proses deposit gagal." }, { status: 400 });
  }
  return redirect("/deposit-settlement");
}

export default function DepositSettlementPage({ loaderData }: Route.ComponentProps) {
  const { rentals, canManage, canApprove, currentUserId, receivedAtDefault } = loaderData;
  const actionData = useActionData<typeof action>();
  return (
    <div className="space-y-6">
      <PageHeader title="Deposit & Settlement" description="Catat deposit yang benar-benar diterima, ajukan potongan, setujui, dan catat pengembalian saldo deposit." />
      {actionData?.error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{actionData.error}</div>}
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Nilai deposit kontrak bukan bukti penerimaan uang. Hanya kuitansi penerimaan yang dicatat di halaman ini yang masuk ke perhitungan settlement. Periksa tagihan sewa/utilitas dan bukti pembayaran secara manual sebelum memasukkan potongan; alokasi pembayaran invoice belum direkonsiliasi otomatis dengan item deposit.
      </div>
      {rentals.length === 0 ? <Card><p className="py-8 text-center text-sm text-stone-500">Belum ada kontrak dengan nilai deposit.</p></Card> : rentals.map((rental) => {
        const settlement = rental.settlement;
        const received = Number(rental.receivedAmount);
        const contracted = Number(rental.contractedDeposit);
        const canRecord = canManage && (!settlement || settlement.status === "rejected") && rental.status !== "draft" && rental.status !== "cancelled";
        const canSubmit = canManage && ["terminated", "expired"].includes(rental.status) && (!settlement || settlement.status === "rejected") && received > 0;
        return (
          <Card key={rental.id} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="font-bold text-stone-900">{rental.code}</h2><p className="mt-1 text-sm text-stone-500">{rental.resident} · {rental.property} / {rental.room}</p><p className="mt-1 text-xs text-stone-400">Status kontrak: {rental.status}</p></div>
              <Badge tone={settlement?.status === "paid" ? "mint" : settlement?.status === "pending_approval" ? "peach" : settlement?.status === "rejected" ? "blush" : "neutral"}>{settlement?.status ? settlement.status.replaceAll("_", " ") : "Belum settlement"}</Badge>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-stone-50 p-3"><p className="text-xs text-stone-500">Deposit kontrak</p><p className="mt-1 font-bold">{money(rental.contractedDeposit)}</p></div>
              <div className="rounded-xl bg-stone-50 p-3"><p className="text-xs text-stone-500">Deposit diterima</p><p className="mt-1 font-bold">{money(rental.receivedAmount)}</p></div>
              <div className="rounded-xl bg-stone-50 p-3"><p className="text-xs text-stone-500">Belum diterima</p><p className="mt-1 font-bold">{money(Math.max(0, contracted - received))}</p></div>
            </div>
            {rental.receipts.length > 0 && <div><h3 className="mb-2 text-sm font-semibold">Riwayat penerimaan</h3><div className="space-y-2">{rental.receipts.map((receipt) => <div key={receipt.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-stone-100 p-3 text-sm"><div><p className="font-semibold">{receipt.number} · {money(receipt.amount)}</p><p className="text-xs text-stone-500">{methodLabel[receipt.method] ?? receipt.method} · {receipt.reference ?? "Tanpa referensi"} · {new Date(receipt.receivedAt).toLocaleDateString("id-ID", { timeZone: "UTC" })}</p><p className="text-xs text-stone-400">Dicatat oleh {receipt.recordedBy}</p>{receipt.notes && <p className="text-xs text-stone-500">{receipt.notes}</p>}{receipt.voidedAt ? <p className="mt-1 text-xs text-rose-600">Dibatalkan oleh {receipt.voidedBy ?? "—"} · {receipt.voidReason}</p> : canManage && (!settlement || settlement.status === "rejected") ? <Form method="post" className="mt-2 flex flex-wrap gap-2"><input type="hidden" name="intent" value="void_receipt"/><input type="hidden" name="rentalId" value={rental.id}/><input type="hidden" name="receiptId" value={receipt.id}/><input name="reason" minLength={5} maxLength={500} required placeholder="Alasan pembatalan kuitansi" className="rounded-lg border px-2 py-1 text-xs"/><Button type="submit" size="sm" variant="danger">Batalkan kuitansi</Button></Form> : null}</div></div>)}</div></div>}
            {canRecord && <details className="rounded-xl border border-stone-200 p-4"><summary className="cursor-pointer text-sm font-semibold">Catat penerimaan deposit</summary>
              <Form method="post" className="mt-3 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="intent" value="receipt"/><input type="hidden" name="rentalId" value={rental.id}/><input type="hidden" name="idempotencyKey" value={rental.idempotencyKey}/>
                <label className="text-xs text-stone-600">Nominal diterima<input name="amount" type="number" min="1" step="0.01" max={Math.max(0, contracted - received)} required className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"/></label>
                <label className="text-xs text-stone-600">Metode<select name="method" required className="mt-1 w-full rounded-xl border px-3 py-2 text-sm">{methods.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <label className="text-xs text-stone-600">Tanggal diterima<input name="receivedAt" type="date" defaultValue={receivedAtDefault} required className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"/></label>
                <label className="text-xs text-stone-600">Nomor referensi / bukti<input name="referenceNumber" maxLength={120} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm" placeholder="Nomor transfer / kuitansi"/></label>
                <label className="text-xs text-stone-600 sm:col-span-2">Catatan<input name="notes" maxLength={500} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"/></label>
                <div className="sm:col-span-2"><Button type="submit">Simpan kuitansi deposit</Button></div>
              </Form>
            </details>}
            {canSubmit && <details className="rounded-xl border border-stone-200 p-4"><summary className="cursor-pointer text-sm font-semibold">{settlement ? "Ajukan ulang settlement" : "Ajukan settlement deposit"}</summary>
              <Form method="post" className="mt-3 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="intent" value="submit"/><input type="hidden" name="rentalId" value={rental.id}/>
                <p className="text-sm sm:col-span-2">Deposit diterima: <strong>{money(rental.receivedAmount)}</strong>. Kuitansi yang dibatalkan tidak dihitung. Masukkan potongan yang telah diperiksa. Kosongkan nominal jika tidak ada potongan.</p>
                {[1, 2, 3].map((row) => <div key={row} className="grid gap-2 rounded-xl bg-stone-50 p-3 sm:col-span-2 sm:grid-cols-3">
                  <label className="text-xs text-stone-600">Kategori potongan {row}<input name="deductionCategory" maxLength={60} placeholder="Kerusakan / tagihan" className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"/></label>
                  <label className="text-xs text-stone-600">Nominal potongan<input name="deductionAmount" type="number" min="0.01" step="0.01" className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"/></label>
                  <label className="text-xs text-stone-600">Uraian potongan<input name="deductionDescription" maxLength={500} placeholder="Alasan dan rincian potongan" className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"/></label>
                </div>)}
                <label className="text-xs text-stone-600 sm:col-span-2">Catatan pengajuan<input name="notes" maxLength={500} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"/></label>
                <div className="sm:col-span-2"><Button type="submit">Kirim untuk persetujuan</Button></div>
              </Form>
              {settlement?.status === "rejected" && <p className="mt-2 text-xs text-rose-600">Ditolak: {settlement.rejectionReason}</p>}
            </details>}
            {settlement && <div className="rounded-xl border border-stone-200 p-4">
              <div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-semibold">{settlement.number}</h3><p className="mt-1 text-xs text-stone-500">Diajukan oleh {settlement.requestedBy}{settlement.approvedBy ? ` · Diproses oleh ${settlement.approvedBy}` : ""}</p></div><Badge tone={settlement.status === "paid" ? "mint" : settlement.status === "rejected" ? "blush" : "neutral"}>{settlement.status.replaceAll("_", " ")}</Badge></div>
              <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3"><p>Diterima: <strong>{money(settlement.receivedAmount)}</strong></p><p>Potongan: <strong>{money(settlement.deductionTotal)}</strong></p><p>Pengembalian: <strong>{money(settlement.refundAmount)}</strong></p></div>
              {settlement.deductions.length > 0 && <ul className="mt-3 space-y-1 text-xs text-stone-600">{settlement.deductions.map((d,i) => <li key={i}>{d.category}: {d.description} · {money(d.amount)}</li>)}</ul>}
              {settlement.notes && <p className="mt-2 text-xs text-stone-500">Catatan: {settlement.notes}</p>}
              {settlement.history.length > 0 && <div className="mt-4 border-t border-stone-100 pt-3"><h4 className="text-xs font-semibold text-stone-600">Riwayat persetujuan & audit</h4><ol className="mt-2 space-y-2">{settlement.history.map((event, index) => <li key={index} className="text-xs text-stone-500"><strong className="text-stone-700">{event.description}</strong> · {event.user} · {new Date(event.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</li>)}</ol></div>}
              {settlement.status === "pending_approval" && canApprove && settlement.requestedById !== currentUserId && <div className="mt-4 flex flex-wrap gap-2">
                <Form method="post"><input type="hidden" name="intent" value="approve"/><input type="hidden" name="settlementId" value={settlement.id}/><Button type="submit">Setujui</Button></Form>
                <Form method="post" className="flex gap-2"><input type="hidden" name="intent" value="reject"/><input type="hidden" name="settlementId" value={settlement.id}/><input name="reason" minLength={5} maxLength={500} required placeholder="Alasan penolakan" className="rounded-xl border px-3 py-2 text-xs"/><Button type="submit" variant="danger">Tolak</Button></Form>
              </div>}
              {settlement.status === "pending_approval" && canApprove && settlement.requestedById === currentUserId && <p className="mt-3 text-xs text-amber-700">Pengaju tidak dapat menyetujui settlement sendiri.</p>}
              {settlement.status === "approved" && canManage && <Form method="post" className="mt-4 grid gap-3 sm:grid-cols-3"><input type="hidden" name="intent" value="paid"/><input type="hidden" name="settlementId" value={settlement.id}/><label className="text-xs text-stone-600">Metode pengembalian<select name="method" defaultValue="" className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"><option value="">Pilih metode</option>{methods.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="text-xs text-stone-600">Referensi transfer<input name="reference" maxLength={120} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"/></label><div className="flex items-end"><Button type="submit">Tandai pengembalian selesai</Button></div></Form>}
              {settlement.status === "paid" && <p className="mt-3 text-xs text-emerald-700">Diselesaikan {settlement.paidAt ? new Date(settlement.paidAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : ""} oleh {settlement.paidBy ?? "—"} · {settlement.payoutMethod ? methodLabel[settlement.payoutMethod] : "Tanpa pembayaran (saldo nol)"} · {settlement.payoutReference ?? "—"}</p>}
            </div>}
          </Card>
        );
      })}
    </div>
  );
}
