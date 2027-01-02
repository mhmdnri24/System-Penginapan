import test from "node:test";
import assert from "node:assert/strict";
import {
  formatDateOnly,
  scheduledBillingAnchor,
} from "../app/modules/billing/services/billing-calendar.server";
import {
  BILLING_RUN_LEASE_DURATION_MS,
  isBillingRunLeaseClaimable,
} from "../app/modules/billing/services/billing-run-lease";

test("scheduled billing returns the anchor when run date is exactly H-3", () => {
  const anchor = scheduledBillingAnchor("2027-01-25", 28, 3);
  assert.ok(anchor);
  assert.equal(formatDateOnly(anchor), "2027-01-28");
});

test("scheduled billing skips dates outside the configured generation offset", () => {
  assert.equal(scheduledBillingAnchor("2027-01-24", 28, 3), null);
  assert.equal(scheduledBillingAnchor("2027-01-26", 28, 3), null);
});

test("scheduled billing supports a zero-day offset on the anchor date", () => {
  const anchor = scheduledBillingAnchor("2027-01-28", 28, 0);
  assert.ok(anchor);
  assert.equal(formatDateOnly(anchor), "2027-01-28");
});

test("scheduled billing respects anchor-day fallback in February", () => {
  const anchor = scheduledBillingAnchor("2027-02-25", 31, 3);
  assert.ok(anchor);
  assert.equal(formatDateOnly(anchor), "2027-02-28");
});

test("scheduled billing rejects invalid generation offsets", () => {
  assert.throws(() => scheduledBillingAnchor("2027-01-25", 28, -1), /0 sampai 30/);
  assert.throws(() => scheduledBillingAnchor("2027-01-25", 28, 31), /0 sampai 30/);
});


test("completed billing runs can never be claimed again", () => {
  assert.equal(isBillingRunLeaseClaimable({ status: "completed", leaseExpiresAt: null }, new Date()), false);
});

test("a running billing run with an unexpired lease cannot be claimed", () => {
  const now = new Date("2027-01-02T00:00:00.000Z");
  assert.equal(isBillingRunLeaseClaimable({
    status: "running",
    leaseExpiresAt: new Date(now.getTime() + 1_000),
  }, now), false);
});

test("an expired or missing lease can be recovered", () => {
  const now = new Date("2027-01-02T00:00:00.000Z");
  assert.equal(isBillingRunLeaseClaimable({
    status: "running",
    leaseExpiresAt: new Date(now.getTime() - 1),
  }, now), true);
  assert.equal(isBillingRunLeaseClaimable({ status: "running", leaseExpiresAt: null }, now), true);
});

test("failed and completed-with-errors runs are retryable", () => {
  const now = new Date("2027-01-02T00:00:00.000Z");
  assert.equal(isBillingRunLeaseClaimable({ status: "failed", leaseExpiresAt: null }, now), true);
  assert.equal(isBillingRunLeaseClaimable({ status: "completed_with_errors", leaseExpiresAt: null }, now), true);
});

test("billing run lease duration is five minutes", () => {
  assert.equal(BILLING_RUN_LEASE_DURATION_MS, 5 * 60 * 1_000);
});
