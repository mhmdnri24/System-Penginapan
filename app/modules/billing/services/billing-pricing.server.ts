import {
  daysBetween,
  nextBillingCycle,
  type DateOnly,
  formatDateOnly,
} from "./billing-calendar.server";

export type ProrataMethod = "actual_calendar_days" | "fixed_30_days";
export type ShortStayPricingMode = "none" | "markup" | "minimum_days" | "combined";

export type InitialRentCalculationInput = {
  startDate: string | Date;
  periodEndExclusive?: string | Date;
  monthlyRent: number | string;
  billingAnchorDay: number;
  prorataMethod: ProrataMethod;
  shortStayPricingMode: ShortStayPricingMode;
  minimumChargeDays: number;
  shortStayMarkupPercent: number | string;
  shortStayMaxDays: number;
};

export type InitialRentCalculation = {
  periodStart: DateOnly;
  periodEndExclusive: DateOnly;
  actualDays: number;
  startsOnAnchor: boolean;
  billableDays: number;
  cycleDays: number;
  denominatorDays: number;
  shortStayEligible: boolean;
  monthlyRent: number;
  rentProrataAmount: number;
  minimumStayAdjustment: number;
  shortStayPremium: number;
  totalRentCharge: number;
  appliedMarkupPercent: number;
  pricingMode: ShortStayPricingMode;
};

function toPositiveIntegerAmount(value: number | string): bigint {
  const normalized = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) throw new Error("Nominal sewa tidak valid.");
  const [whole, fraction = ""] = normalized.split(".");
  const cents = BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
  if (cents < 0n) throw new Error("Nominal sewa tidak boleh negatif.");
  return cents;
}

function toBasisPoints(percent: number | string): bigint {
  const value = Number(percent);
  if (!Number.isFinite(value) || value < 0 || value > 1000) {
    throw new Error("Markup harus berada di antara 0 dan 1000 persen.");
  }
  return BigInt(Math.round(value * 100));
}

function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new Error("Pembagi perhitungan harus lebih besar dari nol.");
  return (numerator * 2n + denominator) / (denominator * 2n);
}

function rupiahFromCents(cents: bigint): number {
  // IDR invoice amount is rounded to whole rupiah (HALF_UP).
  return Number(roundHalfUp(cents, 100n));
}

function roundMonthlyRentByDays(monthlyRentCents: bigint, days: number, denominatorDays: number) {
  return roundHalfUp(monthlyRentCents * BigInt(days), BigInt(denominatorDays));
}

export function calculateInitialRentCharge(input: InitialRentCalculationInput): InitialRentCalculation {
  const cycle = nextBillingCycle(input.startDate, input.billingAnchorDay);
  const requestedEnd = input.periodEndExclusive ? new Date(input.periodEndExclusive) : cycle.periodEndExclusive;
  const effectiveEnd = requestedEnd.getTime() < cycle.periodEndExclusive.getTime() ? requestedEnd : cycle.periodEndExclusive;
  const actualDays = daysBetween(cycle.periodStart, effectiveEnd);
  if (actualDays <= 0) throw new Error("Periode awal harus memiliki durasi minimal satu hari.");
  if (!Number.isInteger(input.minimumChargeDays) || input.minimumChargeDays < 1) {
    throw new Error("Minimum charge days harus minimal satu hari.");
  }
  if (!Number.isInteger(input.shortStayMaxDays) || input.shortStayMaxDays < input.minimumChargeDays) {
    throw new Error("Maksimum short-stay harus sama dengan atau lebih besar dari minimum charge days.");
  }

  // Actual-calendar-days means the actual length of the regular cycle immediately
  // following the initial stub period. Fixed-30 is an explicit alternative policy.
  const fullCycleDays = cycle.startsOnAnchor
    ? daysBetween(cycle.periodStart, cycle.periodEndExclusive)
    : cycle.cycleDays;
  const denominatorDays = input.prorataMethod === "fixed_30_days" ? 30 : fullCycleDays;
  const monthlyRentCents = toPositiveIntegerAmount(input.monthlyRent);
  const markupBps = toBasisPoints(input.shortStayMarkupPercent);
  const actualBaseCents = roundMonthlyRentByDays(monthlyRentCents, actualDays, denominatorDays);

  const shortStayEligible = actualDays <= input.shortStayMaxDays;
  const applyMinimum = shortStayEligible &&
    (input.shortStayPricingMode === "minimum_days" || input.shortStayPricingMode === "combined");
  const billableDays = applyMinimum ? Math.max(actualDays, input.minimumChargeDays) : actualDays;
  const minimumBaseCents = roundMonthlyRentByDays(monthlyRentCents, billableDays, denominatorDays);
  const minimumAdjustmentCents = minimumBaseCents - actualBaseCents;

  const applyMarkup = shortStayEligible &&
    (input.shortStayPricingMode === "markup" || input.shortStayPricingMode === "combined");
  const premiumCents = applyMarkup ? roundHalfUp(minimumBaseCents * markupBps, 10_000n) : 0n;
  const totalCents = actualBaseCents + minimumAdjustmentCents + premiumCents;

  return {
    periodStart: formatDateOnly(cycle.periodStart),
    periodEndExclusive: formatDateOnly(effectiveEnd),
    actualDays,
    startsOnAnchor: cycle.startsOnAnchor,
    billableDays,
    cycleDays: fullCycleDays,
    denominatorDays,
    shortStayEligible,
    monthlyRent: Number(monthlyRentCents) / 100,
    rentProrataAmount: rupiahFromCents(actualBaseCents),
    minimumStayAdjustment: rupiahFromCents(minimumAdjustmentCents),
    shortStayPremium: rupiahFromCents(premiumCents),
    totalRentCharge: rupiahFromCents(totalCents),
    appliedMarkupPercent: applyMarkup ? Number(input.shortStayMarkupPercent) : 0,
    pricingMode: input.shortStayPricingMode,
  };
}

export function calculateFinalCycleRentCharge(input: {
  monthlyRent: number | string;
  periodStart: string | Date;
  periodEndExclusive: string | Date;
  billingAnchorDay: number;
  prorataMethod: ProrataMethod;
}) {
  const periodStart = new Date(input.periodStart);
  const periodEndExclusive = new Date(input.periodEndExclusive);
  const fullCycleEnd = nextBillingCycle(periodStart, input.billingAnchorDay).periodEndExclusive;
  const actualDays = daysBetween(periodStart, periodEndExclusive);
  const cycleDays = daysBetween(periodStart, fullCycleEnd);
  if (actualDays <= 0 || actualDays > cycleDays) {
    throw new Error("Rentang invoice akhir tidak valid.");
  }
  const denominatorDays = input.prorataMethod === "fixed_30_days" ? 30 : cycleDays;
  const monthlyRentCents = toPositiveIntegerAmount(input.monthlyRent);
  const amountCents = roundMonthlyRentByDays(monthlyRentCents, actualDays, denominatorDays);
  return {
    actualDays,
    cycleDays,
    denominatorDays,
    amount: rupiahFromCents(amountCents),
  };
}

export function calculateRecurringRentCharge(monthlyRent: number | string) {
  const cents = toPositiveIntegerAmount(monthlyRent);
  return rupiahFromCents(cents);
}
