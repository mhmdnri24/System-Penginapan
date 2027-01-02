# Payment Refund Lifecycle

Refund requests are scoped to the active organization and to successful Midtrans payments with an invoice allocation.

## Lifecycle

1. A user with `payments.refund` creates a request with an idempotency key, whole-rupiah amount, and reason.
2. The payment row is locked while refundable allocation and outstanding refund reservations are checked. A request cannot exceed the amount allocated to the invoice.
3. A different user must approve or reject the request. Self-approval is rejected.
4. Approval marks the request as submitting before calling Midtrans. The provider request uses the stored `refundKey` and the Midtrans transaction ID.
5. A successful API response means the refund request was accepted, not that funds have reached the customer. The request remains pending confirmation.
6. Midtrans webhook refund entries are matched by `refund_key`. Only an entry with `bank_confirmed_at` marks the refund succeeded.
7. Bank-confirmed refunds increment `PaymentAllocation.refundedAmount`, recalculate invoice paid amount, and can mark the payment refunded when the total confirmed refund reaches the payment amount.

## Safety behavior

- Repeated requests with the same idempotency key return the original request only when all identifying values match.
- Pending approval, submitting, pending confirmation, and needs-review amounts reserve the refundable balance.
- Unknown network outcomes are marked `needs_review`; they are not automatically resubmitted. Check Midtrans status/dashboard before taking manual action.
- A provider response with a definite 4xx rejection is recorded as failed. A duplicate refund key is not silently retried with a new key.
- A webhook that does not match an internal refund request is ignored for ledger purposes. It does not change payment or invoice balances.
- Payment allocation history is preserved; confirmed refunds are tracked separately in `refundedAmount`.

## Midtrans configuration

The server reads these variables from the application environment (see `.env.example`):

- `MIDTRANS_ENVIRONMENT=sandbox` for sandbox; set to `production` only for a deliberate production deployment.
- `MIDTRANS_SERVER_KEY` for server-to-server Refund API requests.
- `MIDTRANS_CLIENT_KEY` for the existing Snap checkout client.
- `MIDTRANS_SIGNATURE_SECRET_KEY` for notification signature verification.
- `MIDTRANS_PREVIOUS_SIGNATURE_SECRET_KEY` is optional and supports a key rotation window.
- `MIDTRANS_MERCHANT_ID` is optional.

Never commit real keys or paste them into issue comments. Restart the application after changing environment variables.

## Sandbox webhook setup

Configure the Midtrans Sandbox payment notification URL to the publicly reachable URL:

```text
https://<your-public-host>/api/webhooks/midtrans
```

The route accepts POST requests. A local `localhost` URL is not reachable by Midtrans; use a secure development tunnel or a deployed staging environment. Keep the application configured with Sandbox keys while testing.

## Recommended end-to-end test

Use a dedicated test resident, test invoice, and a Midtrans Sandbox payment. Do not use a real customer payment or Production credentials.

1. Complete a Sandbox payment and confirm that the payment is `success`, the gateway transaction is `settlement`, and the invoice allocation/paid amount is correct.
2. Sign in as User A with `payments.refund`. Open `/refunds`, submit a whole-rupiah refund amount no greater than the allocated refundable balance, and provide a reason of at least five characters.
3. Confirm the request appears as `pending_approval`. Verify User A cannot approve their own request.
4. Sign in as User B with `payments.refund`. Approve the request once. Confirm the provider accepts it and the request becomes `pending_confirmation`; this is not yet a completed refund.
5. Wait for the later Midtrans refund notification containing `refund_key` and `bank_confirmed_at`. Confirm the webhook is delivered successfully and the request changes to `succeeded`.
6. Verify `PaymentAllocation.refundedAmount` increases exactly once, invoice `paidAmount` and status are recalculated, and the activity log records the confirmation.
7. Replay/deliver the same notification again (if your test tooling allows it). Verify the allocation is not incremented a second time.
8. Test a rejected request separately and verify it releases its reserved refundable amount without calling Midtrans.

If Midtrans accepts the refund but no bank-confirmation notification arrives, leave the request pending confirmation and inspect Midtrans Dashboard/Get Status and webhook delivery logs. Do not manually mark it succeeded or submit it again with a new refund key.

## Midtrans constraints

Midtrans refund capability must be enabled for the merchant account. Refund API is available only for supported payment methods and settled transactions. ShopeePay and OVO do not support partial refunds. Provider-specific maximum refund windows apply. GoPay Static QRIS refunds must use the Midtrans transaction ID.

The app deliberately does not assume all `method=midtrans` transactions support a refund. Provider rejection is persisted for review. Manual bank/cash refunds are outside this API workflow.

## Local validation

After pulling the branch:

```bash
npx prisma migrate deploy
npx prisma generate
npm run typecheck
npm test
npm run build
```
