# Rental Deposit Receipt & Settlement

## Purpose

Track cash deposit receipts separately from the contractual deposit amount. `Rental.depositAmount` is a contract snapshot and is not proof that money was received.

## Receipt workflow

- Staff records each deposit receipt against an active, expired, or terminated rental.
- Amounts use exact two-decimal arithmetic and the cumulative receipt total cannot exceed the contractual deposit.
- Non-cash receipts require an external reference. External references are unique per organization and method.
- A receipt cannot be edited or deleted. Incorrect entries are voided with a mandatory reason and actor; voided receipts remain visible in history but are excluded from balances. Its idempotency key prevents a repeated form submission from creating a duplicate.
- New receipts are locked while a settlement is pending approval, approved, or paid. A rejected settlement may be corrected and resubmitted.

## Settlement workflow

1. The rental must be expired or terminated.
2. Staff submits a settlement using only recorded receipts.
3. Up to 20 deduction rows can be recorded by the service. Each deduction needs a category, description, and positive amount.
4. Total deductions cannot exceed the deposit actually received.
5. A different user with `deposits.approve` must approve or reject the request.
6. An approved settlement can be marked paid. A positive refund requires a payout method and reference.
7. Requests, decisions, receipt entries, and payout completion are written to `ActivityLog`.

## Important accounting boundary

The current payment ledger allocates receipts at invoice level, not invoice-item level. Therefore this module deliberately does not infer that a deposit invoice item has been paid from an invoice allocation, and does not automatically deduct unpaid rent or utility invoices. Staff must verify the actual receipt evidence and review outstanding charges before entering deductions. The page displays this limitation to prevent double counting.

Deposit payouts are recorded as manual settlement disbursements; this workflow does not submit a Midtrans refund. The existing payment refund lifecycle remains separate.

## Permissions

- `deposits.view`: view deposit receipts and settlements.
- `deposits.manage`: record receipts, submit settlement, and record payout completion.
- `deposits.approve`: approve or reject settlement. The requester cannot approve their own request.
