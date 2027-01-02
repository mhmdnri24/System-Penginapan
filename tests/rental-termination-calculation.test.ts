import test from "node:test";
import assert from "node:assert/strict";
import { terminationBillingPeriodStart } from "../app/routes/rentals/services/rental-termination-calculation";

test("termination date uses the anchor that starts its current billing cycle", () => {
  assert.equal(terminationBillingPeriodStart("2026-12-22", "2027-01-02", 28), "2026-12-28");
  assert.equal(terminationBillingPeriodStart("2026-12-22", "2027-01-28", 28), "2026-12-28");
  assert.equal(terminationBillingPeriodStart("2026-12-22", "2027-01-29", 28), "2027-01-28");
});

test("rental start date is used when the rental begins inside the final billing cycle", () => {
  assert.equal(terminationBillingPeriodStart("2027-01-05", "2027-01-10", 28), "2027-01-05");
});

test("anchor day 31 handles February month-end correctly", () => {
  assert.equal(terminationBillingPeriodStart("2027-01-10", "2027-03-01", 31), "2027-02-28");
});
