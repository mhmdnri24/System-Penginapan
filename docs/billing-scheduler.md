# Billing scheduler

The billing scheduler is a one-shot process. It scans active properties, calculates the local calendar date using each property's configured timezone, and invokes recurring billing only when that date matches the configured invoice-generation offset.

## Run manually

```bash
npm run billing:run
```

The command exits with a non-zero status when one or more due properties fail. It writes one JSON line per processed property and a final summary line to stdout; property-level failures are written to stderr.

## Production scheduling

Run `npm run billing:run` from the application release directory once per day using the deployment platform's scheduler (for example, cron, a managed scheduled task, or a container scheduler). The process requires the same `DATABASE_URL` and environment configuration as the web application.

Example cron entry (runs daily at 00:10 server time):

```cron
10 0 * * * cd /app && npm run billing:run >> /var/log/system-penginapan-billing.log 2>&1
```

The scheduler evaluates each property's local date independently, so properties in different timezones are supported. The host cron timezone controls only when the scan starts. For properties whose local date changes after the scan, the next daily run will evaluate the then-current local date.

## Operational notes

- The runner is safe to invoke on non-generation dates; those properties are skipped.
- Invoice generation continues to use the existing `BillingRun` idempotency key and the unique rental/billing-period invoice constraint.
- Do not run multiple copies concurrently until BillingRun claiming/lease semantics are strengthened. The current BillingRun upsert prevents duplicate run rows, but it does not provide an atomic worker claim for an in-progress run.
- This job currently handles recurring invoice generation only. Overdue evaluation, late-fee assessment, payment reconciliation, and smart-lock automation are separate lifecycle jobs and are not implied by this command.
