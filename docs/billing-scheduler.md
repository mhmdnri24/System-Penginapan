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

## Database migration

Apply the new migration before deploying this version:

```bash
npx prisma migrate deploy
npx prisma generate
```

Migration: `20270102120000_billing_run_leases`.

## Lease concurrency integration test

The test suite includes `tests/billing-run-lease.integration.test.ts`. It uses two independent PostgreSQL pool connections to race for one lease, then simulates an expired lease and verifies that the former owner cannot finalize after recovery.

Run it with the normal test command while `DATABASE_URL` points to a disposable/test PostgreSQL database:

```bash
npm test
```

The integration test creates and drops a uniquely named temporary-purpose table in the `public` schema. It does not modify application billing data. If `DATABASE_URL` is absent, this integration test is skipped.

## Operational notes

- The runner is safe to invoke on non-generation dates; those properties are skipped.
- Invoice generation continues to use the existing `BillingRun` idempotency key and the unique rental/billing-period invoice constraint.
- Each `BillingRun` is claimed with one conditional database update. A five-minute lease carries a unique ownership token; the worker renews it periodically (every one-third of the lease duration) and before each rental and may finalize the run only while it still owns an unexpired lease.
- A second scheduler encountering an active lease reports the property as `busy` and does not process it. Expired leases, legacy `running` rows without a lease, failed runs, and `completed_with_errors` runs are eligible for recovery/retry. Fully completed runs are immutable to the scheduler.
- If a worker crashes, recovery is possible after the five-minute lease expires. An old worker cannot heartbeat or finalize after another worker has acquired a new token.
- The lease protects the billing-run orchestration. Invoice-level idempotency remains backed by the unique `(rentalId, billingPeriodId)` constraint.
- This job currently handles recurring invoice generation only. Overdue evaluation, late-fee assessment, payment reconciliation, and smart-lock automation are separate lifecycle jobs and are not implied by this command.
