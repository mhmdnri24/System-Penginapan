import { prisma } from "../../../lib/db.server";

/** Create defaults for a property or return its current Billing Engine profile. */
export async function getOrCreateBillingProfile(propertyId: string) {
  return prisma.propertySetting.upsert({
    where: { propertyId },
    create: {
      propertyId,
      timezone: "Asia/Jakarta",
      billingAnchorDay: 28,
      invoiceGenerationOffsetDays: 3,
      defaultDueOffsetDays: 0,
      prorataMethod: "actual_calendar_days",
      shortStayPricingMode: "combined",
      minimumChargeDays: 5,
      shortStayMarkupPercent: "50.000",
      shortStayMaxDays: 7,
      roundingMode: "HALF_UP",
    },
    update: {},
  });
}

/** Snapshot property billing rules exactly once when a rental becomes active. */
export async function snapshotRentalBillingProfile(rentalId: string) {
  return prisma.$transaction(async (tx) => {
    const rental = await tx.rental.findUnique({
      where: { id: rentalId },
      include: { property: { include: { settings: true } } },
    });
    if (!rental) throw new Error("Data sewa tidak ditemukan.");
    if (rental.billingSnapshot) return rental;

    const profile = rental.property.settings ?? await tx.propertySetting.create({
      data: { propertyId: rental.propertyId },
    });
    const snapshot = {
      version: 1,
      timezone: profile.timezone,
      billingAnchorDay: profile.billingAnchorDay,
      prorataMethod: profile.prorataMethod,
      shortStayPricingMode: profile.shortStayPricingMode,
      minimumChargeDays: profile.minimumChargeDays,
      shortStayMarkupPercent: profile.shortStayMarkupPercent.toString(),
      shortStayMaxDays: profile.shortStayMaxDays,
      defaultDueOffsetDays: profile.defaultDueOffsetDays,
      roundingMode: profile.roundingMode,
      capturedAt: new Date().toISOString(),
    };

    return tx.rental.update({
      where: { id: rentalId },
      data: {
        billingDay: profile.billingAnchorDay,
        billingAnchorDay: profile.billingAnchorDay,
        prorataMethod: profile.prorataMethod,
        shortStayPricingMode: profile.shortStayPricingMode,
        minimumChargeDays: profile.minimumChargeDays,
        shortStayMarkupPercent: profile.shortStayMarkupPercent,
        shortStayMaxDays: profile.shortStayMaxDays,
        billingSnapshot: snapshot,
      },
      include: { property: { include: { settings: true } } },
    });
  });
}
