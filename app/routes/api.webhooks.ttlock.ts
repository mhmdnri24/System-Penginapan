import type { Route } from "./+types/api.webhooks.ttlock";
import { receiveTTLockLockRecord } from "../modules/smart-lock/providers/ttlock/ttlock-webhook.server";

export async function action({ request }: Route.ActionArgs) {
  return receiveTTLockLockRecord(request);
}
