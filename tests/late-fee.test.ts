import test from "node:test";
import assert from "node:assert/strict";
import { calculateLateFee } from "../app/modules/billing/services/late-fee-calculation";

test("fixed late fee is expressed in rupiah and rounded to cents", () => {
  assert.equal(calculateLateFee({ principalOutstanding: 1_000_000, feeType: "fixed", feeValue: 25_000 }), 2_500_000);
});

test("percentage late fee uses unpaid principal only", () => {
  assert.equal(calculateLateFee({ principalOutstanding: 750_000, feeType: "percent", feeValue: 10 }), 7_500_000);
});

test("percentage fee rounds half-up to the nearest cent", () => {
  assert.equal(calculateLateFee({ principalOutstanding: 10.05, feeType: "percent", feeValue: 10 }), 101);
});

test("zero or negative principal and fee produce no late fee", () => {
  assert.equal(calculateLateFee({ principalOutstanding: 0, feeType: "percent", feeValue: 10 }), 0);
  assert.equal(calculateLateFee({ principalOutstanding: 100, feeType: "fixed", feeValue: 0 }), 0);
});
