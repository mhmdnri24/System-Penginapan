import assert from "node:assert/strict";
import testCase from "node:test";
import { assertWholeRupiah, fromRefundCents, toRefundCents } from "../app/modules/billing/services/payment-refund-calculation";

testCase("refund amount parser preserves exact decimal cents", () => {
  assert.equal(toRefundCents("12500.50"), 1_250_050n);
  assert.equal(fromRefundCents(1_250_050n), "12500.50");
});

testCase("refund amount parser rejects malformed precision and non-numeric values", () => {
  assert.throws(() => toRefundCents("100.999"));
  assert.throws(() => toRefundCents("-100"));
  assert.throws(() => toRefundCents("abc"));
});

testCase("Midtrans refund amount must be a positive whole rupiah amount", () => {
  assertWholeRupiah(toRefundCents("1000"));
  assert.throws(() => assertWholeRupiah(toRefundCents("1000.50")));
  assert.throws(() => assertWholeRupiah(0n));
});
