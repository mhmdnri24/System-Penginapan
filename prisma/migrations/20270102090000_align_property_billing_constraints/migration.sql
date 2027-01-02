-- Align the database constraint with the supported due-date offset range.
-- The application validates values from -15 through 30 days.
ALTER TABLE "property_settings"
  DROP CONSTRAINT IF EXISTS "property_settings_billing_values_check";

ALTER TABLE "property_settings"
  ADD CONSTRAINT "property_settings_billing_values_check"
  CHECK (
    "billingAnchorDay" BETWEEN 1 AND 31 AND
    "invoiceGenerationOffsetDays" BETWEEN 0 AND 30 AND
    "defaultDueOffsetDays" BETWEEN -15 AND 30 AND
    "minimumChargeDays" BETWEEN 1 AND 365 AND
    "shortStayMaxDays" BETWEEN 1 AND 60 AND
    "shortStayMaxDays" >= "minimumChargeDays" AND
    "shortStayMarkupPercent" BETWEEN 0 AND 1000 AND
    "gracePeriodDays" BETWEEN 0 AND 90 AND
    "lateFeeValue" >= 0 AND
    ("lateFeeType" <> 'percent' OR "lateFeeValue" <= 100) AND
    "lateFeeType" IN ('fixed', 'percent') AND
    "roundingMode" IN ('HALF_UP', 'HALF_EVEN', 'FLOOR', 'CEIL')
  );
