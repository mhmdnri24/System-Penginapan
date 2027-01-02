import test from "node:test";
import assert from "node:assert/strict";
import { calculateInitialRentCharge, calculateFinalCycleRentCharge, calculateRecurringRentCharge } from "../app/modules/billing/services/billing-pricing.server";
import { nextAnchorAfter, formatDateOnly } from "../app/modules/billing/services/billing-calendar.server";

const defaults = {
  monthlyRent: 1_500_000,
  billingAnchorDay: 28,
  prorataMethod: "actual_calendar_days" as const,
  shortStayPricingMode: "combined" as const,
  minimumChargeDays: 5,
  shortStayMarkupPercent: 50,
  shortStayMaxDays: 7,
};

test("initial 3-day stay applies minimum 5 days and 50% markup", () => {
  const result = calculateInitialRentCharge({ ...defaults, startDate: "2026-12-25" });
  assert.equal(result.periodStart, "2026-12-25");
  assert.equal(result.periodEndExclusive, "2026-12-28");
  assert.equal(result.actualDays, 3);
  assert.equal(result.cycleDays, 31);
  assert.equal(result.billableDays, 5);
  assert.equal(result.rentProrataAmount, 145_161);
  assert.equal(result.minimumStayAdjustment, 96_774);
  assert.equal(result.shortStayPremium, 120_968);
  assert.equal(result.totalRentCharge, 362_903);
});

test("8-day initial period is outside short-stay eligibility", () => {
  const result = calculateInitialRentCharge({ ...defaults, startDate: "2026-12-20" });
  assert.equal(result.actualDays, 8);
  assert.equal(result.billableDays, 8);
  assert.equal(result.minimumStayAdjustment, 0);
  assert.equal(result.shortStayPremium, 0);
});

test("check-in on anchor starts a full cycle without short-stay markup", () => {
  const result = calculateInitialRentCharge({ ...defaults, startDate: "2026-12-28" });
  assert.equal(result.periodEndExclusive, "2027-01-28");
  assert.equal(result.actualDays, 31);
  assert.equal(result.totalRentCharge, 1_500_000);
  assert.equal(result.shortStayPremium, 0);
});

test("check-in exactly on anchor is charged as one full cycle even when next month length differs", () => {
  const result = calculateInitialRentCharge({ ...defaults, startDate: "2027-01-28" });
  assert.equal(result.actualDays, 31);
  assert.equal(result.denominatorDays, 31);
  assert.equal(result.totalRentCharge, 1_500_000);
});

test("initial rental ending before anchor only bills occupied days, while combined short-stay policy still applies", () => {
  const result = calculateInitialRentCharge({ ...defaults, startDate: "2026-12-25", periodEndExclusive: "2026-12-27" });
  assert.equal(result.actualDays, 2);
  assert.equal(result.periodEndExclusive, "2026-12-27");
  assert.equal(result.billableDays, 5);
  assert.equal(result.totalRentCharge, 362_903);
});

test("final partial cycle is prorated without short-stay markup", () => {
  const result = calculateFinalCycleRentCharge({
    monthlyRent: 1_500_000,
    periodStart: "2027-01-28",
    periodEndExclusive: "2027-02-07",
    billingAnchorDay: 28,
    prorataMethod: "actual_calendar_days",
  });
  assert.equal(result.actualDays, 10);
  assert.equal(result.cycleDays, 31);
  assert.equal(result.amount, 483_871);
});

test("anchor day 31 falls back to the last day in February", () => {
  assert.equal(formatDateOnly(nextAnchorAfter("2027-02-27", 31)), "2027-02-28");
  assert.equal(formatDateOnly(nextAnchorAfter("2027-02-28", 31)), "2027-03-31");
});

test("configured rounding mode is applied to recurring rent amounts", () => {
  assert.equal(calculateRecurringRentCharge("100.50", "HALF_UP"), 101);
  assert.equal(calculateRecurringRentCharge("100.50", "HALF_EVEN"), 100);
  assert.equal(calculateRecurringRentCharge("100.50", "FLOOR"), 100);
  assert.equal(calculateRecurringRentCharge("100.50", "CEIL"), 101);
});

test("HALF_EVEN rounds an exact tie to the nearest even rupiah", () => {
  assert.equal(calculateRecurringRentCharge("101.50", "HALF_EVEN"), 102);
});

test("initial rent calculation applies configured rounding mode", () => {
  const input = {
    ...defaults,
    monthlyRent: "100.50",
    startDate: "2027-01-28",
    shortStayPricingMode: "none" as const,
    minimumChargeDays: 1,
    shortStayMaxDays: 7,
  };
  assert.equal(calculateInitialRentCharge({ ...input, roundingMode: "HALF_UP" }).totalRentCharge, 101);
  assert.equal(calculateInitialRentCharge({ ...input, roundingMode: "HALF_EVEN" }).totalRentCharge, 100);
  assert.equal(calculateInitialRentCharge({ ...input, roundingMode: "FLOOR" }).totalRentCharge, 100);
  assert.equal(calculateInitialRentCharge({ ...input, roundingMode: "CEIL" }).totalRentCharge, 101);
});

test("final-cycle rent calculation applies configured rounding mode", () => {
  const input = {
    monthlyRent: "100.50",
    periodStart: "2027-01-28",
    periodEndExclusive: "2027-02-28",
    billingAnchorDay: 28,
    prorataMethod: "actual_calendar_days" as const,
  };
  assert.equal(calculateFinalCycleRentCharge({ ...input, roundingMode: "HALF_UP" }).amount, 101);
  assert.equal(calculateFinalCycleRentCharge({ ...input, roundingMode: "HALF_EVEN" }).amount, 100);
  assert.equal(calculateFinalCycleRentCharge({ ...input, roundingMode: "FLOOR" }).amount, 100);
  assert.equal(calculateFinalCycleRentCharge({ ...input, roundingMode: "CEIL" }).amount, 101);
});
