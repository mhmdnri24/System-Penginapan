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

export const propertySettingsSchema = z.object({
  timezone: z.string().trim().min(1).max(64).default("Asia/Jakarta"),
  gracePeriodDays: z.coerce.number().int().min(0).max(90).default(3),
  autoSuspendAccess: z.boolean().default(false),
  invoiceGenerationDay: z.coerce.number().int().min(1).max(31).default(1),
  defaultDueDay: z.coerce.number().int().min(1).max(31).default(5),
  billingAnchorDay: z.coerce.number().int().min(1).max(28).default(28),
  invoiceGenerationOffsetDays: z.coerce.number().int().min(0).max(30).default(3),
  defaultDueOffsetDays: z.coerce.number().int().min(-15).max(30).default(0),
  prorataMethod: z.enum(PRORATA_METHOD_VALUES).default("actual_calendar_days"),
  shortStayPricingMode: z.enum(SHORT_STAY_PRICING_MODE_VALUES).default("combined"),
  minimumChargeDays: z.coerce.number().int().min(1).max(365).default(5),
  shortStayMarkupPercent: nonNegativeDecimalString.default("50.00"),
  shortStayMaxDays: z.coerce.number().int().min(1).max(60).default(7),
  roundingMode: z.enum(ROUNDING_MODE_VALUES).default("HALF_UP"),
  lateFeeType: z.enum(LATE_FEE_TYPE_VALUES).default("fixed"),
  lateFeeValue: nonNegativeDecimalString.default("0"),
});

export type PropertySettingsInput = z.infer<typeof propertySettingsSchema>;