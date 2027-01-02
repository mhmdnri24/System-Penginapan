CREATE TYPE "RefundRequestStatus" AS ENUM (
  'pending_approval',
  'rejected',
  'submitting',
  'pending_confirmation',
  'succeeded',
  'failed',
  'needs_review'
);

CREATE TABLE "refund_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL,
  "paymentId" UUID NOT NULL,
  "invoiceId" UUID,
  "amount" DECIMAL(15,2) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "status" "RefundRequestStatus" NOT NULL DEFAULT 'pending_approval',
  "idempotencyKey" VARCHAR(120) NOT NULL,
  "refundKey" VARCHAR(80) NOT NULL,
  "providerRefundId" TEXT,
  "providerStatus" TEXT,
  "providerResponse" JSONB,
  "requestedById" UUID NOT NULL,
  "approvedById" UUID,
  "approvedAt" TIMESTAMPTZ(6),
  "bankConfirmedAt" TIMESTAMPTZ(6),
  "failureReason" TEXT,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refund_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "refund_requests_idempotencyKey_key" ON "refund_requests"("idempotencyKey");
CREATE UNIQUE INDEX "refund_requests_refundKey_key" ON "refund_requests"("refundKey");
CREATE INDEX "refund_requests_organizationId_status_createdAt_idx" ON "refund_requests"("organizationId", "status", "createdAt");
CREATE INDEX "refund_requests_paymentId_status_idx" ON "refund_requests"("paymentId", "status");
CREATE INDEX "refund_requests_invoiceId_status_idx" ON "refund_requests"("invoiceId", "status");

ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_paymentId_fkey"
  FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_invoiceId_fkey"
  FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_requestedById_fkey"
  FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_approvedById_fkey"
  FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_amount_positive_check" CHECK ("amount" > 0);
