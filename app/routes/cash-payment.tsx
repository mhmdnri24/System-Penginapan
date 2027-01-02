import { randomUUID } from "node:crypto";
import { Form, Link, redirect, useActionData, useNavigation } from "react-router";
import type { Route } from "./+types/cash-payment";
import { PageHeader } from "../components/page-header";
import { Alert, Button, Card, Field, Input } from "../components/ui";
import { requirePermission } from "../lib/auth.server";
import { prisma } from "../lib/db.server";
import { recordCashPayment } from "../modules/billing/services/cash-payment.server";

function money(value: string | number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value));
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const auth = await requirePermission(request, "invoices.view");
  const invoice = await prisma.invoice.findFirst({
    where: { id: params.invoiceId, rental: { organizationId: auth.organization.id } },
    include: {
      rental: {
        include: {
          property: { select: { name: true } },
          room: { select: { code: true, name: true } },
          residents: { where: { isPrimary: true, status: "active" }, include: { resident: { select: { fullName: true } } } },
        },
      },
    },
  });
  if (!invoice) throw new Response("Invoice tidak ditemukan.", { status: 404 });
  if (["draft", "cancelled", "paid"].includes(invoice.status)) {
    throw new Response("Invoice tidak dapat menerima pembayaran cash.", { status: 409 });
  }
  const balance = Math.max(0, Number(invoice.totalAmount.toString()) - Number(invoice.paidAmount.toString()));
  return {
    invoice: {
      id: invoice.id,
      number: invoice.invoiceNumber,
      total: money(invoice.totalAmount.toString()),
      paid: money(invoice.paidAmount.toString()),
      balance,
      balanceLabel: money(balance),
      resident: invoice.rental.residents[0]?.resident.fullName ?? "Penghuni belum ditentukan",
      property: invoice.rental.property.name,
      room: invoice.rental.room.name ?? invoice.rental.room.code,
    },
    idempotencyKey: randomUUID(),
    canReceive: auth.permissions.includes("payments.create"),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const auth = await requirePermission(request, "payments.create");
  const form = await request.formData();
  const amount = Number(form.get("amount"));
  const idempotencyKey = String(form.get("idempotencyKey") ?? "");
  const notes = String(form.get("notes") ?? "").trim();
  if (notes.length > 500) return { ok: false, message: "Catatan maksimal 500 karakter." };
  try {
    const result = await recordCashPayment({
      invoiceId: params.invoiceId,
      organizationId: auth.organization.id,
      userId: auth.user.id,
      idempotencyKey,
      amount,
      notes,
      ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
      userAgent: request.headers.get("user-agent"),
    });
    return redirect(`/tagihan/${params.invoiceId}?cashPayment=${encodeURIComponent(result.paymentNumber)}`);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Pembayaran cash gagal dicatat." };
  }
}

export default function CashPaymentPage({ loaderData }: Route.ComponentProps) {
  const { invoice, idempotencyKey } = loaderData;
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  return (
    <div className="space-y-5">
      <PageHeader
        title="Terima Pembayaran Cash"
        description={`${invoice.number} · ${invoice.resident} · ${invoice.property} / ${invoice.room}`}
        actions={<Link to={`/tagihan/${invoice.id}`} className="soft rounded-full px-4 py-2 text-sm font-semibold">Kembali ke Invoice</Link>}
      />
      {result?.message && <Alert tone="danger" title={result.message} />}
      <div className="grid gap-4 md:grid-cols-3">
        <Card><p className="text-xs text-stone-500">Total Invoice</p><p className="mt-1 text-xl font-bold">{invoice.total}</p></Card>
        <Card><p className="text-xs text-stone-500">Sudah Dibayar</p><p className="mt-1 text-xl font-bold">{invoice.paid}</p></Card>
        <Card><p className="text-xs text-stone-500">Sisa Tagihan</p><p className="mt-1 text-xl font-bold text-emerald-700">{invoice.balanceLabel}</p></Card>
      </div>
      <Card className="max-w-2xl space-y-5">
        <div>
          <h2 className="font-bold text-brand">Pencatatan penerimaan tunai</h2>
          <p className="mt-1 text-sm text-stone-500">Pembayaran akan langsung dicatat sebagai berhasil dan dialokasikan ke invoice. Pastikan uang sudah diterima sebelum menyimpan.</p>
        </div>
        <Form method="post" className="space-y-4">
          <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
          <Field label="Nominal diterima (IDR)" hint={`Maksimal ${invoice.balanceLabel}. Pembayaran sebagian diperbolehkan.`}>
            <Input name="amount" type="number" min="1" max={invoice.balance} step="1" defaultValue={invoice.balance} required />
          </Field>
          <Field label="Catatan / bukti penerimaan" hint="Opsional, maksimal 500 karakter.">
            <Input name="notes" maxLength={500} placeholder="Contoh: diterima di kantor oleh petugas..." />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={busy}>Simpan Pembayaran Cash</Button>
            <Link to={`/tagihan/${invoice.id}`}><Button type="button" variant="secondary">Batal</Button></Link>
          </div>
        </Form>
      </Card>
    </div>
  );
}
