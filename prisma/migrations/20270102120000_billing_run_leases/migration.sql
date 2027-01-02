-- Add an expiring ownership lease to BillingRun so only one worker can
-- process a property/date pair at a time, with safe recovery after a crash.
ALTER TABLE "billing_runs"
  ADD COLUMN "leaseOwner" VARCHAR(160),
  ADD COLUMN "leaseToken" UUID,
  ADD COLUMN "leaseExpiresAt" TIMESTAMPTZ(6),
  ADD COLUMN "heartbeatAt" TIMESTAMPTZ(6);

CREATE INDEX "billing_runs_status_lease_expires_at_idx"
  ON "billing_runs" ("status", "leaseExpiresAt");
