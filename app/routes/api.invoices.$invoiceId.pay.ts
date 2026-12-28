import type { Route } from "./+types/api.invoices.$invoiceId.pay";
import { requirePermission } from "../lib/auth.server";
import { createMidtransSnapPayment } from "../modules/billing/integrations/midtrans/midtrans.server";

export async function action({ request, params }: Route.ActionArgs) {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  const auth = await requirePermission(request, "payments.create");
  const idempotencyKey = request.headers.get("Idempotency-Key") ?? "";
  let body: { amount?: number } = {};
  try {
    body = await request.json() as { amount?: number };
  } catch {
    // Empty JSON body means pay the full outstanding balance.
  }
  try {
    const result = await createMidtransSnapPayment({
      invoiceId: params.invoiceId,
      organizationId: auth.organization.id,
      idempotencyKey,
      requestedAmount: body.amount,
    });
    return Response.json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Pembayaran tidak dapat dibuat.";
    return Response.json({ error: message }, { status: 400 });
  }
}
