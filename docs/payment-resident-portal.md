# Payment flows: admin cash and resident portal

## Scope

The payment experience has two entry points backed by the same `Payment`, `PaymentAllocation`, and invoice balance ledger.

- Admin desktop: record cash receipts from an invoice detail page. A cash receipt is posted as a successful payment and allocated to that invoice in one database transaction.
- Resident mobile portal: residents can view only invoices linked to their own active resident record and create online payments through Midtrans Core API using BCA VA, BNI VA, BRI VA, or QRIS.

## Resident portal access

An admin with `users.manage` opens a resident record and uses **Akses Portal**. The resident must have an email address. The admin sets an initial password (or resets an existing linked account) and gives the credentials to the resident through a secure channel.

The portal uses a separate, HTTP-only cookie named `__kost_resident_session`; it does not grant organization membership or admin permissions. Every invoice, payment, and QR image request is scoped by both the authenticated resident ID and organization ID.

## Midtrans Core API

The resident flow uses `POST /v2/charge` on the sandbox or production API host, never the Snap endpoint.

- BCA, BNI, and BRI use `payment_type=bank_transfer` with the selected bank.
- QRIS uses `payment_type=qris` and the configured `gopay` acquirer.
- The payment detail page displays the returned VA number or proxies the QR image through an authenticated server route. The server validates the Midtrans host and QR endpoint path before fetching the image.
- Payment completion is never inferred from the browser. The existing `/api/webhooks/midtrans` endpoint validates the notification signature and posts the allocation in the same transaction as payment status changes.
- The existing reconciliation runner checks `pending`, `unknown`, and `creating` gateway attempts.

Only one active/uncertain Midtrans attempt is allowed per invoice. Cash receipt is blocked while an online attempt is active so the resident cannot pay online and then also pay the same balance in cash before the gateway status is known.

## Midtrans dashboard and environment

Use sandbox credentials for testing. Configure the Payment Notification URL to:

```text
https://YOUR_PUBLIC_HOST/api/webhooks/midtrans
```

The webhook URL must be reachable by Midtrans over HTTPS. Keep `MIDTRANS_SERVER_KEY` and `MIDTRANS_SIGNATURE_SECRET_KEY` server-side only. Core API is available by default in Sandbox; production Core API requires activation by Midtrans.

## Manual sandbox checklist

1. In the admin app, open an unpaid invoice and record a partial cash receipt. Verify the payment appears in `/pembayaran`, the allocation appears on the invoice, and the remaining balance decreases.
2. Try recording cash above the current balance; the server must reject it.
3. Activate portal access for a test resident and sign in at `/portal/login`.
4. Confirm the resident can see only their own invoices and payment history. Try opening another resident's invoice/payment URL; it must return 404.
5. Create BCA, BNI, and BRI VA test transactions separately. Confirm the bank and VA number shown match the Core API response.
6. Create a QRIS test transaction. Confirm the QR image is loaded through the authenticated portal endpoint.
7. Complete a Sandbox payment and verify that the signed webhook changes the payment to success and updates the invoice balance.
8. Replay the same notification and verify that no duplicate allocation is created.
9. Test an interrupted/unknown request and confirm the UI tells the resident not to pay again while reconciliation is pending.
10. Verify that an active online attempt blocks a cash receipt until its status is resolved.

Do not test with Production credentials or real funds until Sandbox validation and Midtrans production Core API activation are complete.
