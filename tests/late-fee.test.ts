import test from "node:test";
import assert from "node:assert/strict";
import { calculateLateFee, isPastDueAfterGracePeriod } from "../app/modules/billing/services/late-fee-calculation";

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


test("invoice is not overdue on the due date or during the grace period", () => {
  assert.equal(isPastDueAfterGracePeriod({
    assessmentDate: new Date("2027-01-02T00:00:00.000Z"),
    dueDate: new Date("2026-12-30T00:00:00.000Z"),
    gracePeriodDays: 3,
  }), false);
});

test("invoice becomes overdue on the day after the grace period ends", () => {
  assert.equal(isPastDueAfterGracePeriod({
    assessmentDate: new Date("2027-01-03T00:00:00.000Z"),
    dueDate: new Date("2026-12-30T00:00:00.000Z"),
    gracePeriodDays: 3,
  }), true);
});

test("overdue calculation uses calendar dates and validates grace period", () => {
  assert.equal(isPastDueAfterGracePeriod({
    assessmentDate: new Date("2027-01-01T23:59:59.000Z"),
    dueDate: new Date("2026-12-31T23:59:59.000Z"),
    gracePeriodDays: 0,
  }), true);
  assert.throws(() => isPastDueAfterGracePeriod({
    assessmentDate: new Date("2027-01-01T00:00:00.000Z"),
    dueDate: new Date("2026-12-31T00:00:00.000Z"),
    gracePeriodDays: -1,
  }));
});
