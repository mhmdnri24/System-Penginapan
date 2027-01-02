CREATE TABLE "invoice_penalties" (
  "id" UUID NOT NULL,
  "invoiceId" UUID NOT NULL,
  "idempotencyKey" VARCHAR(160) NOT NULL,
  "amount" DECIMAL(15,2) NOT NULL,
  "principalOutstanding" DECIMAL(15,2) NOT NULL,
  "feeType" VARCHAR(20) NOT NULL,
  "feeValue" DECIMAL(15,2) NOT NULL,
  "gracePeriodDays" INTEGER NOT NULL,
  "dueDate" DATE NOT NULL,
  "assessedAt" TIMESTAMPTZ(6) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'assessed',
  "reversedAt" TIMESTAMPTZ(6),
  "reversedBy" UUID,
  "reversalReason" TEXT,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "invoice_penalties_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "invoice_penalties_invoiceId_fkey"
    FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "invoice_penalties_amount_check" CHECK ("amount" > 0),
  CONSTRAINT "invoice_penalties_principal_check" CHECK ("principalOutstanding" > 0),
  CONSTRAINT "invoice_penalties_status_check" CHECK ("status" IN ('assessed', 'reversed')),
  CONSTRAINT "invoice_penalties_reversal_check" CHECK (
    ("status" = 'assessed' AND "reversedAt" IS NULL AND "reversalReason" IS NULL)
    OR ("status" = 'reversed' AND "reversedAt" IS NOT NULL AND "reversalReason" IS NOT NULL)
  )
);
CREATE UNIQUE INDEX "invoice_penalties_idempotencyKey_key" ON "invoice_penalties"("idempotencyKey");
CREATE UNIQUE INDEX "invoice_penalties_invoiceId_key" ON "invoice_penalties"("invoiceId");
CREATE INDEX "invoice_penalties_status_assessedAt_idx" ON "invoice_penalties"("status", "assessedAt");
CREATE INDEX "invoice_penalties_invoiceId_assessedAt_idx" ON "invoice_penalties"("invoiceId", "assessedAt");
