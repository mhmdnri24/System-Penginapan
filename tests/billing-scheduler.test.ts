import test from "node:test";
import assert from "node:assert/strict";
import {
  formatDateOnly,
  scheduledBillingAnchor,
} from "../app/modules/billing/services/billing-calendar.server";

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
