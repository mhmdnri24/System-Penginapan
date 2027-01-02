import test from "node:test";
import assert from "node:assert/strict";
import { calculateDepositSettlement, toDepositCents } from "../app/routes/rentals/services/rental-deposit-settlement-calculation";

test("deposit refund is based on receipts actually recorded, not contract amount", () => {
  assert.deepEqual(calculateDepositSettlement("500000.00", []), {
    receivedAmount: "500000.00", deductionTotal: "0.00", refundAmount: "500000.00",
  });
});

test("deductions reduce only the received deposit", () => {
  assert.deepEqual(calculateDepositSettlement("500000", ["125000", "25000.50"]), {
    receivedAmount: "500000.00", deductionTotal: "150000.50", refundAmount: "349999.50",
  });
});

test("rejects deductions greater than deposit received", () => {
  assert.throws(() => calculateDepositSettlement("100000", ["100000.01"]), /tidak boleh melebihi/);
});

test("rejects zero, negative, malformed, and excess precision amounts", () => {
  assert.throws(() => calculateDepositSettlement("0", []));
  assert.throws(() => toDepositCents("-1"));
  assert.throws(() => toDepositCents("1.001"));
  assert.throws(() => toDepositCents("abc"));
});
