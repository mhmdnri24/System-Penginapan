import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/db.server";
import { propertySettingsSchema } from "../../../schemas/property/property-settings-schema";
import type { PropertyActorContext } from "../types/property-types";
import { PropertyDomainError } from "../types/property-types";

export async function updatePropertySettings(
  actor: PropertyActorContext,
  propertyId: string,
  rawInput: unknown,
) {
  const settings = propertySettingsSchema.parse(rawInput);

  const property = await prisma.property.findFirst({
    where: { id: propertyId, organizationId: actor.organizationId },
    select: { id: true, code: true, name: true },
  });

  if (!property) {
    throw new PropertyDomainError("NOT_FOUND", "Properti tidak ditemukan.", 404);
  }

  return prisma.$transaction(async (tx) => {
    const upserted = await tx.propertySetting.upsert({
      where: { propertyId },
      create: {
        propertyId,
        timezone: settings.timezone,
        gracePeriodDays: settings.gracePeriodDays,
        autoSuspendAccess: settings.autoSuspendAccess,
        invoiceGenerationDay: settings.invoiceGenerationDay,
        defaultDueDay: settings.defaultDueDay,
        billingAnchorDay: settings.billingAnchorDay,
        invoiceGenerationOffsetDays: settings.invoiceGenerationOffsetDays,
        defaultDueOffsetDays: settings.defaultDueOffsetDays,
        prorataMethod: settings.prorataMethod,
        shortStayPricingMode: settings.shortStayPricingMode,
        minimumChargeDays: settings.minimumChargeDays,
        shortStayMarkupPercent: new Prisma.Decimal(settings.shortStayMarkupPercent),
        shortStayMaxDays: settings.shortStayMaxDays,
        roundingMode: settings.roundingMode,
        lateFeeType: settings.lateFeeType,
        lateFeeValue: new Prisma.Decimal(settings.lateFeeValue),
      },
      update: {
        timezone: settings.timezone,
        gracePeriodDays: settings.gracePeriodDays,
        autoSuspendAccess: settings.autoSuspendAccess,
        invoiceGenerationDay: settings.invoiceGenerationDay,
        defaultDueDay: settings.defaultDueDay,
        billingAnchorDay: settings.billingAnchorDay,
        invoiceGenerationOffsetDays: settings.invoiceGenerationOffsetDays,
        defaultDueOffsetDays: settings.defaultDueOffsetDays,
        prorataMethod: settings.prorataMethod,
        shortStayPricingMode: settings.shortStayPricingMode,
        minimumChargeDays: settings.minimumChargeDays,
        shortStayMarkupPercent: new Prisma.Decimal(settings.shortStayMarkupPercent),
        shortStayMaxDays: settings.shortStayMaxDays,
        roundingMode: settings.roundingMode,
        lateFeeType: settings.lateFeeType,
        lateFeeValue: new Prisma.Decimal(settings.lateFeeValue),
      },
    });

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        userId: actor.userId,
        action: "property.settings_updated",
        entityType: "PropertySetting",
        entityId: property.id,
        description: `Memperbarui pengaturan properti ${property.code}`,
        metadata: {
          propertyId: property.id,
          propertyCode: property.code,
          billingAnchorDay: upserted.billingAnchorDay,
          prorataMethod: upserted.prorataMethod,
          shortStayPricingMode: upserted.shortStayPricingMode,
          autoSuspendAccess: upserted.autoSuspendAccess,
        },
        ipAddress: actor.ipAddress ?? null,
        userAgent: actor.userAgent ?? null,
      },
    });

    return upserted;
  });
}