ALTER TABLE "payment_allocations"
ADD COLUMN "refundedAmount" DECIMAL(15,2) NOT NULL DEFAULT 0;
