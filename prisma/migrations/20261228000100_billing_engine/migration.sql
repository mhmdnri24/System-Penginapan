-- Billing Engine: anchor-day billing, initial pro-rata pricing and Midtrans Snap metadata.
-- Existing invoices/payments are preserved. New defaults apply to newly created records.

ALTER TYPE "InvoiceItemType" ADD VALUE IF NOT EXISTS 'minimum_stay_adjustment';
ALTER TYPE "InvoiceItemType" ADD VALUE IF NOT EXISTS 'short_stay_premium';
ALTER TYPE "PaymentMethodType" ADD VALUE IF NOT EXISTS 'midtrans';

CREATE TYPE "InvoiceType" AS ENUM ('initial', 'recurring', 'adjustment', 'final');
CREATE TYPE "ProrataMethod" AS ENUM ('actual_calendar_days', 'fixed_30_days');
CREATE TYPE "ShortStayPricingMode" AS ENUM ('none', 'markup', 'minimum_days', 'combined');
CREATE TYPE "BillingRunStatus" AS ENUM ('running', 'completed', 'completed_with_errors', 'failed');

ALTER TABLE "property_settings"
  ADD COLUMN "billingAnchorDay" INTEGER NOT NULL DEFAULT 28,
  ADD COLUMN "invoiceGenerationOffsetDays" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN "defaultDueOffsetDays" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "prorataMethod" "ProrataMethod" NOT NULL DEFAULT 'actual_calendar_days',
  ADD COLUMN "shortStayPricingMode" "ShortStayPricingMode" NOT NULL DEFAULT 'combined',
  ADD COLUMN "minimumChargeDays" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN "shortStayMarkupPercent" DECIMAL(7,3) NOT NULL DEFAULT 50.000,
  ADD COLUMN "shortStayMaxDays" INTEGER NOT NULL DEFAULT 7,
  ADD COLUMN "roundingMode" VARCHAR(20) NOT NULL DEFAULT 'HALF_UP';

ALTER TABLE "rentals"
  ALTER COLUMN "billingDay" SET DEFAULT 28,
  ADD COLUMN "billingAnchorDay" INTEGER NOT NULL DEFAULT 28,
  ADD COLUMN "prorataMethod" "ProrataMethod" NOT NULL DEFAULT 'actual_calendar_days',
  ADD COLUMN "shortStayPricingMode" "ShortStayPricingMode" NOT NULL DEFAULT 'combined',
  ADD COLUMN "minimumChargeDays" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN "shortStayMarkupPercent" DECIMAL(7,3) NOT NULL DEFAULT 50.000,
  ADD COLUMN "shortStayMaxDays" INTEGER NOT NULL DEFAULT 7,
  ADD COLUMN "billingSnapshot" JSONB;

-- Preserve the legacy billing day for rentals that already existed before this migration.
-- New rentals receive the new property defaults (anchor 28 / combined short-stay).
UPDATE "rentals"
SET "billingAnchorDay" = "billingDay",
    "shortStayPricingMode" = 'none',
    "shortStayMarkupPercent" = 0,
    "billingSnapshot" = jsonb_build_object(
      'version', 1,
      'source', 'legacy_migration',
      'billingAnchorDay', "billingDay",
      'prorataMethod', 'actual_calendar_days',
      'shortStayPricingMode', 'none',
      'minimumChargeDays', 5,
      'shortStayMarkupPercent', '0.000',
      'shortStayMaxDays', 7
    );

-- Exact period boundaries, not calendar month/year, identify a billing period.
DROP INDEX IF EXISTS "billing_periods_propertyId_periodMonth_periodYear_key";
CREATE UNIQUE INDEX "billing_periods_propertyId_startDate_endDate_key"
  ON "billing_periods" ("propertyId", "startDate", "endDate");
CREATE INDEX "billing_periods_propertyId_periodYear_periodMonth_idx"
  ON "billing_periods" ("propertyId", "periodYear", "periodMonth");

ALTER TABLE "invoices"
  ADD COLUMN "invoiceType" "InvoiceType" NOT NULL DEFAULT 'recurring',
  ADD COLUMN "periodStart" DATE,
  ADD COLUMN "periodEndExclusive" DATE,
  ADD COLUMN "pricingSnapshot" JSONB;

ALTER TABLE "invoice_items"
  ADD COLUMN "actualDays" INTEGER,
  ADD COLUMN "billableDays" INTEGER,
  ADD COLUMN "cycleDays" INTEGER,
  ADD COLUMN "markupPercent" DECIMAL(7,3),
  ADD COLUMN "calculationSnapshot" JSONB;

ALTER TABLE "payments"
  ADD COLUMN "unallocatedAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN "idempotencyKey" VARCHAR(120);
CREATE UNIQUE INDEX "payments_idempotencyKey_key" ON "payments" ("idempotencyKey");

ALTER TABLE "payment_gateway_transactions"
  ADD COLUMN "snapToken" TEXT,
  ADD COLUMN "invoiceId" UUID,
  ADD COLUMN "grossAmount" DECIMAL(15,2),
  ADD COLUMN "fraudStatus" TEXT,
  ADD COLUMN "signatureVerifiedAt" TIMESTAMPTZ(6);

ALTER TABLE "payment_gateway_transactions"
  ADD CONSTRAINT "payment_gateway_transactions_invoiceId_fkey"
  FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "payment_gateway_transactions_invoiceId_status_idx"
  ON "payment_gateway_transactions" ("invoiceId", "status");

CREATE TABLE "billing_runs" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "propertyId" UUID NOT NULL,
  "runNumber" VARCHAR(50) NOT NULL,
  "billingDate" DATE NOT NULL,
  "status" "BillingRunStatus" NOT NULL DEFAULT 'running',
  "totalRentals" INTEGER NOT NULL DEFAULT 0,
  "generatedCount" INTEGER NOT NULL DEFAULT 0,
  "skippedCount" INTEGER NOT NULL DEFAULT 0,
  "failedCount" INTEGER NOT NULL DEFAULT 0,
  "idempotencyKey" VARCHAR(120) NOT NULL,
  "errorSummary" JSONB,
  "startedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "billing_runs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "billing_runs_runNumber_key" ON "billing_runs" ("runNumber");
CREATE UNIQUE INDEX "billing_runs_idempotencyKey_key" ON "billing_runs" ("idempotencyKey");
CREATE INDEX "billing_runs_propertyId_billingDate_status_idx"
  ON "billing_runs" ("propertyId", "billingDate", "status");

ALTER TABLE "billing_runs"
  ADD CONSTRAINT "billing_runs_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "billing_runs"
  ADD CONSTRAINT "billing_runs_propertyId_fkey"
  FOREIGN KEY ("propertyId") REFERENCES "properties"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "property_settings"
  ADD CONSTRAINT "property_settings_billing_values_check"
  CHECK (
    "billingAnchorDay" BETWEEN 1 AND 31 AND
    "invoiceGenerationOffsetDays" >= 0 AND
    "defaultDueOffsetDays" >= 0 AND
    "minimumChargeDays" > 0 AND
    "shortStayMaxDays" >= "minimumChargeDays" AND
    "shortStayMarkupPercent" >= 0
  );

ALTER TABLE "rentals"
  ADD CONSTRAINT "rentals_billing_values_check"
  CHECK (
    "billingAnchorDay" BETWEEN 1 AND 31 AND
    "minimumChargeDays" > 0 AND
    "shortStayMaxDays" >= "minimumChargeDays" AND
    "shortStayMarkupPercent" >= 0
  );

ALTER TABLE "billing_periods"
  ADD CONSTRAINT "billing_periods_valid_range_check"
  CHECK ("startDate" < "endDate");
