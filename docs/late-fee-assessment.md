# Late fee assessment

Apply the migration and regenerate Prisma Client before deploying:

```bash
npx prisma migrate deploy
npx prisma generate
npm run typecheck
npm test
npm run build
```

Run the one-shot assessment daily after midnight in the application's configured operating timezone:

```bash
npm run billing:late-fees
```

Example cron (server timezone):

```cron
15 0 * * * cd /app && npm run billing:late-fees >> /var/log/system-penginapan-late-fees.log 2>&1
```

The job assesses each invoice once, after due date plus the property's grace period. Percentage fees use unpaid principal (subtotal minus discount and payments already received), not prior penalties. The ledger row and invoice totals are updated in one serializable transaction while holding an invoice row lock. Reversals require the `invoices.late_fee.reverse` permission and a reason. They are available from the invoice detail page (`/tagihan/:invoiceId`) and written to ActivityLog with actor, IP address, user agent, amount, and reason. A fee cannot be reversed after a payment has been allocated against the penalty portion. Grant the new permission to the appropriate roles from **Role & Permission**.
