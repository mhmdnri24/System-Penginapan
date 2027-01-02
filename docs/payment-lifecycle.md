# Payment lifecycle

## Midtrans payment allocation

Successful Midtrans notifications are processed in a database transaction. The handler locks the payment row and then the invoice row with PostgreSQL `FOR UPDATE` before reading allocations or changing invoice totals. This serializes different payments targeting the same invoice and duplicate notifications for the same payment. The payment status transition, allocation ledger insert, unallocated balance, invoice paid amount, and invoice status commit together.

Webhook delivery remains idempotent through the unique provider/event fingerprint and the payment status guard. A repeated settlement does not create another allocation.

## Reconciliation runner

The one-shot runner checks older Midtrans transactions in `pending`, `unknown`, or `creating` state through Midtrans Get Status and routes the response through the normal signature and webhook processing path:

```bash
npm run midtrans:reconcile
```

Optional environment variables:

- `MIDTRANS_RECONCILE_OLDER_THAN_MINUTES` — default `5`, allowed 1–10080.
- `MIDTRANS_RECONCILE_LIMIT` — default `50`, allowed 1–500.

Example cron (run every five minutes):

```cron
*/5 * * * * cd /app && npm run midtrans:reconcile >> /var/log/system-penginapan-midtrans-reconcile.log 2>&1
```

Run only one scheduled instance at a time until a dedicated reconciliation lease is introduced. The runner is safe to retry because successful notifications use the same idempotent processing path, but overlapping instances may perform duplicate provider status requests.

## Refunds

Midtrans `refund` and `partial_refund` notifications remain deliberately unposted to the accounting ledger. They are recorded for review and must not be interpreted as a completed local refund allocation. Do not manually set a payment to `refunded` based only on the notification. A separate refund request/approval/settlement ledger is required before enabling automatic refund posting.

## Operational verification

After deployment:

```bash
npm run typecheck
npm test
npm run build
npm run midtrans:reconcile
```

Use sandbox transactions to verify a settlement, repeated webhook delivery, and reconciliation of a delayed notification before enabling the scheduled job in production.
