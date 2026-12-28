import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/db.server";
import {
  createPropertySchema,
  propertyListQuerySchema,
  updatePropertySchema,
} from "../../../schemas/property/property-schema";
import { propertySettingsSchema } from "../../../schemas/property/property-settings-schema";
 
import type {
  PropertyActorContext,
  PropertyDetailRecord,
  PropertyListResult,
  PropertyStatistics, 
} from "../types/property-types";
import  {PropertyDomainError
} from "../types/property-types";
 

const propertyDetailInclude = {
  settings: true,
  _count: {
    select: {
      buildings: true,
      roomTypes: true,
      rentals: true,
      billingPeriods: true,
      automationRules: true,
      billingRuns: true,
    },
  },
} satisfies Prisma.PropertyInclude;

function isPrismaUniqueError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

function isPrismaFkError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003";
}

export async function listProperties(
  actor: PropertyActorContext,
  rawQuery: unknown,
): Promise<PropertyListResult> {
  const query = propertyListQuerySchema.parse(rawQuery);
  const where: Prisma.PropertyWhereInput = {
    organizationId: actor.organizationId,
    ...(query.status !== "all" ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { code: { contains: query.search, mode: "insensitive" } },
            { name: { contains: query.search, mode: "insensitive" } },
            { address: { contains: query.search, mode: "insensitive" } },
            { city: { contains: query.search, mode: "insensitive" } },
            { province: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [rows, total, totalProperties, activeProperties, totalBuildings, totalRooms, activeRooms] =
    await Promise.all([
      prisma.property.findMany({
        where,
        orderBy: { [query.sortBy]: query.sortDir },
        skip,
        take: query.pageSize,
        select: {
          id: true,
          code: true,
          name: true,
          address: true,
          city: true,
          province: true,
          postalCode: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              buildings: true,
              roomTypes: true,
              rentals: true,
            },
          },
        },
      }),
      prisma.property.count({ where }),
      prisma.property.count({ where: { organizationId: actor.organizationId } }),
      prisma.property.count({
        where: { organizationId: actor.organizationId, status: "active" },
      }),
      prisma.building.count({
        where: { property: { organizationId: actor.organizationId } },
      }),
      prisma.room.count({
        where: {
          floor: { building: { property: { organizationId: actor.organizationId } } },
        },
      }),
      prisma.room.count({
        where: {
          status: "active",
          floor: { building: { property: { organizationId: actor.organizationId } } },
        },
      }),
    ]);

  const statistics: PropertyStatistics = {
    totalProperties,
    activeProperties,
    inactiveProperties: Math.max(0, totalProperties - activeProperties),
    totalBuildings,
    totalRooms,
    activeRooms,
  };

  return {
    items: rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      address: row.address,
      city: row.city,
      province: row.province,
      postalCode: row.postalCode,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      buildingCount: row._count.buildings,
      roomTypeCount: row._count.roomTypes,
      rentalCount: row._count.rentals,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    statistics,
  };
}

export async function getPropertyById(
  actor: PropertyActorContext,
  propertyId: string,
): Promise<PropertyDetailRecord> {
  const property = await prisma.property.findFirst({
    where: { id: propertyId, organizationId: actor.organizationId },
    include: propertyDetailInclude,
  });

  if (!property) {
    throw new PropertyDomainError("NOT_FOUND", "Properti tidak ditemukan.", 404);
  }

  return property;
}

export async function getPropertyActivityLogs(
  actor: PropertyActorContext,
  propertyId: string,
  limit = 25,
) {
  await getPropertyById(actor, propertyId);

  return prisma.activityLog.findMany({
    where: {
      organizationId: actor.organizationId,
      entityId: propertyId,
      entityType: { in: ["Property", "PropertySetting"] },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      action: true,
      entityType: true,
      description: true,
      metadata: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function createPropertyWithSettings(
  actor: PropertyActorContext,
  rawPropertyInput: unknown,
  rawSettingsInput?: unknown,
): Promise<PropertyDetailRecord> {
  const input = createPropertySchema.parse(rawPropertyInput);
  const settings = propertySettingsSchema.parse(rawSettingsInput ?? {});

  const existing = await prisma.property.findFirst({
    where: { organizationId: actor.organizationId, code: input.code },
    select: { id: true },
  });
  if (existing) {
    throw new PropertyDomainError(
      "DUPLICATE_CODE",
      `Kode properti "${input.code}" sudah digunakan di organisasi ini.`,
      409,
    );
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const created = await tx.property.create({
        data: {
          organizationId: actor.organizationId,
          code: input.code,
          name: input.name,
          address: input.address ?? null,
          city: input.city ?? null,
          province: input.province ?? null,
          postalCode: input.postalCode ?? null,
          status: input.status,
          settings: {
            create: {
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
          },
        },
        include: propertyDetailInclude,
      });

      await tx.activityLog.create({
        data: {
          organizationId: actor.organizationId,
          userId: actor.userId,
          action: "property.created",
          entityType: "Property",
          entityId: created.id,
          description: `Membuat properti ${created.code} - ${created.name}`,
          metadata: {
            code: created.code,
            name: created.name,
            status: created.status,
          },
          ipAddress: actor.ipAddress ?? null,
          userAgent: actor.userAgent ?? null,
        },
      });

      return created;
    });
  } catch (err) {
    if (isPrismaUniqueError(err)) {
      throw new PropertyDomainError(
        "DUPLICATE_CODE",
        `Kode properti "${input.code}" sudah digunakan di organisasi ini.`,
        409,
      );
    }
    throw err;
  }
}

export async function updateProperty(
  actor: PropertyActorContext,
  propertyId: string,
  rawInput: unknown,
): Promise<PropertyDetailRecord> {
  const input = updatePropertySchema.parse(rawInput);

  const current = await prisma.property.findFirst({
    where: { id: propertyId, organizationId: actor.organizationId },
  });
  if (!current) {
    throw new PropertyDomainError("NOT_FOUND", "Properti tidak ditemukan.", 404);
  }

  if (input.code && input.code !== current.code) {
    const duplicate = await prisma.property.findFirst({
      where: {
        organizationId: actor.organizationId,
        code: input.code,
        NOT: { id: propertyId },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new PropertyDomainError(
        "DUPLICATE_CODE",
        `Kode properti "${input.code}" sudah digunakan di organisasi ini.`,
        409,
      );
    }
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.property.update({
        where: { id: propertyId },
        data: {
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.address !== undefined ? { address: input.address || null } : {}),
          ...(input.city !== undefined ? { city: input.city || null } : {}),
          ...(input.province !== undefined ? { province: input.province || null } : {}),
          ...(input.postalCode !== undefined ? { postalCode: input.postalCode || null } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
        },
        include: propertyDetailInclude,
      });

      const action =
        current.status !== updated.status
          ? updated.status === "inactive"
            ? "property.deactivated"
            : "property.reactivated"
          : "property.updated";

      await tx.activityLog.create({
        data: {
          organizationId: actor.organizationId,
          userId: actor.userId,
          action,
          entityType: "Property",
          entityId: updated.id,
          description: `Memperbarui properti ${updated.code} - ${updated.name}`,
          metadata: {
            previousStatus: current.status,
            nextStatus: updated.status,
            code: updated.code,
            name: updated.name,
          },
          ipAddress: actor.ipAddress ?? null,
          userAgent: actor.userAgent ?? null,
        },
      });

      return updated;
    });
  } catch (err) {
    if (isPrismaUniqueError(err)) {
      throw new PropertyDomainError(
        "DUPLICATE_CODE",
        `Kode properti "${input.code}" sudah digunakan di organisasi ini.`,
        409,
      );
    }
    throw err;
  }
}

export async function setPropertyStatus(
  actor: PropertyActorContext,
  propertyId: string,
  status: "active" | "inactive",
): Promise<PropertyDetailRecord> {
  return updateProperty(actor, propertyId, { status });
}

export async function deletePropertySafely(
  actor: PropertyActorContext,
  propertyId: string,
): Promise<void> {
  const existing = await prisma.property.findFirst({
    where: { id: propertyId, organizationId: actor.organizationId },
    include: propertyDetailInclude,
  });

  if (!existing) {
    throw new PropertyDomainError("NOT_FOUND", "Properti tidak ditemukan.", 404);
  }

  const hasDependencies =
    existing._count.buildings > 0 ||
    existing._count.roomTypes > 0 ||
    existing._count.rentals > 0 ||
    existing._count.billingPeriods > 0 ||
    existing._count.automationRules > 0 ||
    existing._count.billingRuns > 0;

  if (hasDependencies) {
    throw new PropertyDomainError(
      "HAS_DEPENDENCIES",
      "Properti memiliki data operasional terkait; gunakan deactivate (status inactive).",
      409,
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.property.delete({ where: { id: propertyId } });
      await tx.activityLog.create({
        data: {
          organizationId: actor.organizationId,
          userId: actor.userId,
          action: "property.deleted",
          entityType: "Property",
          entityId: propertyId,
          description: `Menghapus properti ${existing.code} - ${existing.name}`,
          metadata: { code: existing.code, name: existing.name },
          ipAddress: actor.ipAddress ?? null,
          userAgent: actor.userAgent ?? null,
        },
      });
    });
  } catch (err) {
    if (isPrismaFkError(err)) {
      throw new PropertyDomainError(
        "HAS_DEPENDENCIES",
        "Properti tidak dapat dihapus karena masih direferensikan data lain.",
        409,
      );
    }
    throw err;
  }
}