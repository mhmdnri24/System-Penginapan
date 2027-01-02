CREATE TYPE "DepositSettlementStatus" AS ENUM ('pending_approval', 'approved', 'rejected', 'paid');

CREATE TABLE "rental_deposit_receipts" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "rentalId" UUID NOT NULL,
  "receiptNumber" VARCHAR(50) NOT NULL,
  "idempotencyKey" VARCHAR(120) NOT NULL,
  "amount" DECIMAL(15,2) NOT NULL,
  "method" "PaymentMethodType" NOT NULL,
  "referenceNumber" VARCHAR(120),
  "receivedAt" DATE NOT NULL,
  "notes" VARCHAR(500),
  "recordedById" UUID NOT NULL,
  "voidedById" UUID,
  "voidedAt" TIMESTAMPTZ(6),
  "voidReason" VARCHAR(500),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rental_deposit_receipts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "rental_deposit_settlements" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "rentalId" UUID NOT NULL,
  "settlementNumber" VARCHAR(50) NOT NULL,
  "status" "DepositSettlementStatus" NOT NULL DEFAULT 'pending_approval',
  "receivedAmount" DECIMAL(15,2) NOT NULL,
  "deductionTotal" DECIMAL(15,2) NOT NULL DEFAULT 0,
  "refundAmount" DECIMAL(15,2) NOT NULL,
  "notes" VARCHAR(500),
  "requestedById" UUID NOT NULL,
  "approvedById" UUID,
  "paidById" UUID,
  "approvedAt" TIMESTAMPTZ(6),
  "paidAt" TIMESTAMPTZ(6),
  "payoutMethod" "PaymentMethodType",
  "payoutReference" VARCHAR(120),
  "rejectionReason" VARCHAR(500),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "rental_deposit_settlements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "rental_deposit_deductions" (
  "id" UUID NOT NULL,
  "settlementId" UUID NOT NULL,
  "category" VARCHAR(60) NOT NULL,
  "description" VARCHAR(500) NOT NULL,
  "amount" DECIMAL(15,2) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rental_deposit_deductions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "rental_deposit_receipts_org_method_reference_key" ON "rental_deposit_receipts"("organizationId", "method", "referenceNumber") WHERE "referenceNumber" IS NOT NULL;
CREATE UNIQUE INDEX "rental_deposit_receipts_receiptNumber_key" ON "rental_deposit_receipts"("receiptNumber");
CREATE UNIQUE INDEX "rental_deposit_receipts_idempotencyKey_key" ON "rental_deposit_receipts"("idempotencyKey");
CREATE INDEX "rental_deposit_receipts_organizationId_receivedAt_idx" ON "rental_deposit_receipts"("organizationId", "receivedAt");
CREATE INDEX "rental_deposit_receipts_rentalId_receivedAt_idx" ON "rental_deposit_receipts"("rentalId", "receivedAt");
CREATE UNIQUE INDEX "rental_deposit_settlements_rentalId_key" ON "rental_deposit_settlements"("rentalId");
CREATE UNIQUE INDEX "rental_deposit_settlements_settlementNumber_key" ON "rental_deposit_settlements"("settlementNumber");
CREATE INDEX "rental_deposit_settlements_organizationId_status_createdAt_idx" ON "rental_deposit_settlements"("organizationId", "status", "createdAt");
CREATE INDEX "rental_deposit_deductions_settlementId_idx" ON "rental_deposit_deductions"("settlementId");

ALTER TABLE "rental_deposit_receipts"
  ADD CONSTRAINT "rental_deposit_receipts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "rental_deposit_receipts_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "rentals"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "rental_deposit_receipts_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "rental_deposit_receipts_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "rental_deposit_settlements"
  ADD CONSTRAINT "rental_deposit_settlements_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "rental_deposit_settlements_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "rentals"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "rental_deposit_settlements_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "rental_deposit_settlements_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "rental_deposit_settlements_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "rental_deposit_deductions"
  ADD CONSTRAINT "rental_deposit_deductions_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "rental_deposit_settlements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "rental_deposit_receipts" ADD CONSTRAINT "rental_deposit_receipts_amount_positive_check" CHECK ("amount" > 0);
ALTER TABLE "rental_deposit_settlements" ADD CONSTRAINT "rental_deposit_settlements_amounts_nonnegative_check" CHECK ("receivedAmount" > 0 AND "deductionTotal" >= 0 AND "refundAmount" >= 0), ADD CONSTRAINT "rental_deposit_settlements_amounts_balance_check" CHECK ("receivedAmount" = "deductionTotal" + "refundAmount"), ADD CONSTRAINT "rental_deposit_settlements_paid_fields_check" CHECK ("status" <> 'paid' OR ("paidAt" IS NOT NULL AND "paidById" IS NOT NULL));
ALTER TABLE "rental_deposit_deductions" ADD CONSTRAINT "rental_deposit_deductions_amount_positive_check" CHECK ("amount" > 0);
