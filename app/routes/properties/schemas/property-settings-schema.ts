import { z } from "zod";

export const PRORATA_METHOD_VALUES = ["actual_calendar_days", "fixed_30_days"] as const;
export const SHORT_STAY_PRICING_MODE_VALUES = [
  "none",
  "markup",
  "minimum_days",
  "combined",
] as const;
export const ROUNDING_MODE_VALUES = ["HALF_UP", "HALF_EVEN", "FLOOR", "CEIL"] as const;
export const LATE_FEE_TYPE_VALUES = ["fixed", "percent"] as const;

const nonNegativeDecimalString = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).trim())
  .refine((value) => /^\d+(\.\d{1,3})?$/.test(value), "Format angka desimal tidak valid")
  .refine((value) => Number(value) >= 0, "Nilai tidak boleh negatif");

const nonNegativeMoneyDecimalString = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).trim())
  .refine((value) => /^\\d+(\\.\\d{1,2})?$/.test(value), "Nilai denda maksimal 2 angka desimal.")
  .refine((value) => Number(value) >= 0, "Nilai tidak boleh negatif.");

const validTimezone = z.string().trim().min(1).max(64).refine((value) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, "Zona waktu tidak valid.");

export const propertySettingsSchema = z.object({
  timezone: validTimezone.default("Asia/Jakarta"),
  gracePeriodDays: z.coerce.number().int().min(0).max(90).default(3),
  autoSuspendAccess: z.boolean().default(false),
  billingAnchorDay: z.coerce.number().int().min(1).max(31).default(28),
  invoiceGenerationOffsetDays: z.coerce.number().int().min(0).max(30).default(3),
  defaultDueOffsetDays: z.coerce.number().int().min(-15).max(30).default(0),
  prorataMethod: z.enum(PRORATA_METHOD_VALUES).default("actual_calendar_days"),
  shortStayPricingMode: z.enum(SHORT_STAY_PRICING_MODE_VALUES).default("combined"),
  minimumChargeDays: z.coerce.number().int().min(1).max(365).default(5),
  shortStayMarkupPercent: nonNegativeDecimalString
    .refine((value) => Number(value) <= 1000, "Markup maksimal 1000 persen.")
    .default("50.00"),
  shortStayMaxDays: z.coerce.number().int().min(1).max(60).default(7),
  roundingMode: z.enum(ROUNDING_MODE_VALUES).default("HALF_UP"),
  lateFeeType: z.enum(LATE_FEE_TYPE_VALUES).default("fixed"),
  lateFeeValue: nonNegativeMoneyDecimalString.default("0"),
}).superRefine((settings, context) => {
  if (settings.minimumChargeDays > settings.shortStayMaxDays) {
    context.addIssue({
      code: "custom",
      path: ["shortStayMaxDays"],
      message: "Batas short-stay harus sama dengan atau lebih besar dari minimum hari tagihan.",
    });
  }
  if (settings.lateFeeType === "percent" && Number(settings.lateFeeValue) > 100) {
    context.addIssue({
      code: "custom",
      path: ["lateFeeValue"],
      message: "Denda persentase tidak boleh melebihi 100 persen.",
    });
  }
});

export type PropertySettingsInput = z.infer<typeof propertySettingsSchema>;
