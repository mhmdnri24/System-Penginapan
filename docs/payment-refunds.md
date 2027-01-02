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

Use sandbox credentials for an end-to-end test. Do not test an actual customer refund in production until Midtrans refund capability, supported payment channel, and bank confirmation webhook behavior have been verified.
