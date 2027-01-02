ALTER TABLE "payment_allocations"
ADD COLUMN "refundedAmount" DECIMAL(15,2) NOT NULL DEFAULT 0;

ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_refunded_amount_check" CHECK ("refundedAmount" >= 0 AND "refundedAmount" <= "amount");
