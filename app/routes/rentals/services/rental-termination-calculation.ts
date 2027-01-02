import { addDays, nextAnchorAfter, parseDateOnly, formatDateOnly } from "../../../modules/billing/services/billing-calendar.server";

/**
 * Returns the beginning of the billing cycle containing an exclusive
 * termination date. If the rental began later, its own start date wins.
 */
export function terminationBillingPeriodStart(
  rentalStartDate: string | Date,
  effectiveDate: string | Date,
  billingAnchorDay: number,
) {
  const nextAnchor = nextAnchorAfter(addDays(effectiveDate, -1), billingAnchorDay);
  const priorAnchor = nextAnchorAfter(addDays(nextAnchor, -32), billingAnchorDay);
  const rentalStart = parseDateOnly(rentalStartDate);
  return formatDateOnly(rentalStart > priorAnchor ? rentalStart : priorAnchor);
}
