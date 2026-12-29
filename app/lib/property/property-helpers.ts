import type { RecordStatus } from "../../generated/prisma/client";
import type { PropertySettingsInput } from "../../routes/properties/schemas/property-settings-schema";
// import type { PropertySettingsInput } from "../../schemas/property/property-settings-schema";

export function parseBooleanFormValue(value: FormDataEntryValue | null, fallback = false): boolean {
  if (typeof value !== "string") return fallback;
  return value === "true" || value === "on" || value === "1";
}

export function extractPropertyFormData(formData: FormData) {
  return {
    code: String(formData.get("code") ?? ""),
    name: String(formData.get("name") ?? ""),
    address: String(formData.get("address") ?? ""),
    city: String(formData.get("city") ?? ""),
    province: String(formData.get("province") ?? ""),
    postalCode: String(formData.get("postalCode") ?? ""),
    status: (String(formData.get("status") ?? "active") === "inactive"
      ? "inactive"
      : "active") as RecordStatus,
  };
}

function getStringOrDefault(formData: FormData, key: string, fallback: string): string {
  const value = formData.get(key);
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed === "" ? fallback : trimmed;
}

export function extractPropertySettingsFormData(formData: FormData): PropertySettingsInput {
  const rawShortStay = getStringOrDefault(formData, "shortStayPricingMode", "combined");
  const rawRounding = getStringOrDefault(formData, "roundingMode", "HALF_UP");
  const rawProrata = getStringOrDefault(formData, "prorataMethod", "actual_calendar_days");
  const rawLateFeeType = getStringOrDefault(formData, "lateFeeType", "fixed");

  return {
    timezone: getStringOrDefault(formData, "timezone", "Asia/Jakarta"),
    gracePeriodDays: Number(getStringOrDefault(formData, "gracePeriodDays", "3")),
    autoSuspendAccess: parseBooleanFormValue(formData.get("autoSuspendAccess"), false),
    invoiceGenerationDay: Number(getStringOrDefault(formData, "invoiceGenerationDay", "1")),
    defaultDueDay: Number(getStringOrDefault(formData, "defaultDueDay", "5")),
    billingAnchorDay: Number(getStringOrDefault(formData, "billingAnchorDay", "28")),
    invoiceGenerationOffsetDays: Number(
      getStringOrDefault(formData, "invoiceGenerationOffsetDays", "3"),
    ),
    defaultDueOffsetDays: Number(getStringOrDefault(formData, "defaultDueOffsetDays", "0")),
    prorataMethod: rawProrata === "fixed_30_days" ? "fixed_30_days" : "actual_calendar_days",
    shortStayPricingMode: (["none", "markup", "minimum_days", "combined"].includes(rawShortStay)
      ? rawShortStay
      : "combined") as PropertySettingsInput["shortStayPricingMode"],
    minimumChargeDays: Number(getStringOrDefault(formData, "minimumChargeDays", "5")),
    shortStayMarkupPercent: getStringOrDefault(formData, "shortStayMarkupPercent", "50.00"),
    shortStayMaxDays: Number(getStringOrDefault(formData, "shortStayMaxDays", "7")),
    roundingMode: (["HALF_UP", "HALF_EVEN", "FLOOR", "CEIL"].includes(rawRounding)
      ? rawRounding
      : "HALF_UP") as PropertySettingsInput["roundingMode"],
    lateFeeType: rawLateFeeType === "percent" ? "percent" : "fixed",
    lateFeeValue: getStringOrDefault(formData, "lateFeeValue", "0"),
  };
}