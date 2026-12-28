import type { Route } from "./+types/api.webhooks.midtrans";
import { processMidtransNotification, type MidtransNotification } from "../modules/billing/integrations/midtrans/midtrans.server";

export async function action({ request }: Route.ActionArgs) {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  let payload: MidtransNotification;
  try {
    payload = await request.json() as MidtransNotification;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  try {
    const result = await processMidtransNotification(payload);
    return Response.json({ status: "ok", ...result }, { status: 200 });
  } catch (error) {
    if (error instanceof Response) return error;
    return Response.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
