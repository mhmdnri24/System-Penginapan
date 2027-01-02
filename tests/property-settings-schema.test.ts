import test from "node:test";
import assert from "node:assert/strict";
import { propertySettingsSchema } from "../app/routes/properties/schemas/property-settings-schema";

const defaults = propertySettingsSchema.parse({});

test("property settings accept valid IANA timezones", () => {
  assert.equal(propertySettingsSchema.parse({ ...defaults, timezone: "Asia/Makassar" }).timezone, "Asia/Makassar");
});

test("property settings reject invalid timezones", () => {
  assert.equal(propertySettingsSchema.safeParse({ ...defaults, timezone: "Not/A_Timezone" }).success, false);
});

test("property settings reject minimum stay greater than short-stay eligibility", () => {
  const result = propertySettingsSchema.safeParse({
    ...defaults,
    minimumChargeDays: 8,
    shortStayMaxDays: 7,
  });
  assert.equal(result.success, false);
});

test("property settings reject markup above the pricing engine limit", () => {
  assert.equal(propertySettingsSchema.safeParse({ ...defaults, shortStayMarkupPercent: "1000.001" }).success, false);
});

test("percentage late fee cannot exceed 100 percent", () => {
  assert.equal(propertySettingsSchema.safeParse({
    ...defaults,
    lateFeeType: "percent",
    lateFeeValue: "100.01",
  }).success, false);
});
