import { Prisma, type UtilityReadingStatus } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/db.server";
import { utilityConfigSchema, utilityMeterSchema, utilityReadingSchema } from "../schemas/utility-schema";
import type { UtilityActorContext } from "../types/utility-types";
import { UtilityDomainError } from "../types/utility-types";

const roomScope = (organizationId: string) => ({
  floor: { building: { property: { organizationId } } },
});

function log(tx: Prisma.TransactionClient, actor: UtilityActorContext, action: string, entityType: string, entityId: string, description: string) {
  return tx.activityLog.create({ data: {
    organizationId: actor.organizationId, userId: actor.userId, action, entityType, entityId, description,
    ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null,
  }});
}

export async function getUtilityDashboard(actor: UtilityActorContext) {
  const [rooms, configs, meters, readings] = await Promise.all([
    prisma.room.findMany({
      where: roomScope(actor.organizationId),
      select: { id: true, code: true, name: true, floor: { select: { name: true, floorNumber: true, building: { select: { name: true, property: { select: { name: true } } } } } } },
      orderBy: [{ floor: { building: { property: { name: "asc" } } } }, { code: "asc" }],
    }),
    prisma.roomUtilityConfig.findMany({
      where: { room: roomScope(actor.organizationId) },
      include: {
        room: {
          select: {
            code: true,
            floor: {
              select: {
                building: {
                  select: {
                    name: true,
                    property: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: [{ isActive: "desc" }, { effectiveFrom: "desc" }],
    }),
    prisma.utilityMeter.findMany({
      where: { room: roomScope(actor.organizationId) },
      include: {
        room: {
          select: {
            code: true,
            floor: {
              select: {
                building: {
                  select: {
                    name: true,
                    property: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
        _count: { select: { readings: true } },
      },
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    }),
    prisma.utilityReading.findMany({
      where: { utilityMeter: { room: roomScope(actor.organizationId) } },
      include: { utilityMeter: { include: { room: { select: { code: true } } } }, invoiceItem: { select: { id: true } } },
      orderBy: [{ readingDate: "desc" }, { createdAt: "desc" }],
      take: 100,
    }),
  ]);
  return {
    rooms: rooms.map((r) => ({
      id: r.id, code: r.code, name: r.name,
      label: [r.floor.building.property.name, r.floor.building.name, r.floor.name || `Lantai ${r.floor.floorNumber}`, r.code].join(" · "),
    })),
    configs: configs.map((c) => ({ ...c, fixedAmount: c.fixedAmount ? Number(c.fixedAmount) : null, unitPrice: c.unitPrice ? Number(c.unitPrice) : null, roomCode: c.room.code, propertyName: c.room.floor.building.property.name, buildingName: c.room.floor.building.name })),
    meters: meters.map((m) => ({ ...m, roomCode: m.room.code, propertyName: m.room.floor.building.property.name, buildingName: m.room.floor.building.name, readingCount: m._count.readings })),
    readings: readings.map((r) => ({ ...r, previousValue: Number(r.previousValue), currentValue: Number(r.currentValue), consumption: Number(r.consumption), unitPrice: r.unitPrice ? Number(r.unitPrice) : null, amount: Number(r.consumption) * Number(r.unitPrice ?? 0), roomCode: r.utilityMeter.room.code, hasInvoice: Boolean(r.invoiceItem) })),
    statistics: {
      rooms: rooms.length,
      activeMeters: meters.filter((m) => m.isActive).length,
      activeConfigs: configs.filter((c) => c.isActive).length,
      draftReadings: readings.filter((r) => r.status === "draft").length,
    },
  };
}

async function assertRoom(actor: UtilityActorContext, roomId: string) {
  const room = await prisma.room.findFirst({ where: { id: roomId, ...roomScope(actor.organizationId) }, select: { id: true, code: true } });
  if (!room) throw new UtilityDomainError("Kamar tidak ditemukan pada organisasi aktif.", 404);
  return room;
}

export async function createUtilityConfig(actor: UtilityActorContext, raw: unknown) {
  const input = utilityConfigSchema.parse(raw);
  const room = await assertRoom(actor, input.roomId);
  const created = await prisma.$transaction(async (tx) => {
    if (input.isActive) await tx.roomUtilityConfig.updateMany({ where: { roomId: input.roomId, utilityType: input.utilityType, isActive: true }, data: { isActive: false, effectiveUntil: input.effectiveFrom } });
    const row = await tx.roomUtilityConfig.create({ data: {
      roomId: input.roomId, utilityType: input.utilityType, billingType: input.billingType,
      fixedAmount: input.billingType === "fixed" ? new Prisma.Decimal(input.fixedAmount ?? 0) : null,
      unitPrice: input.billingType === "metered" ? new Prisma.Decimal(input.unitPrice ?? 0) : null,
      effectiveFrom: input.effectiveFrom, effectiveUntil: input.effectiveUntil, isActive: input.isActive,
    }});
    await log(tx, actor, "utility.config.created", "RoomUtilityConfig", row.id, `Membuat konfigurasi utilitas ${input.utilityType} untuk kamar ${room.code}`);
    return row;
  });
  return created;
}

export async function createUtilityMeter(actor: UtilityActorContext, raw: unknown) {
  const input = utilityMeterSchema.parse(raw);
  const room = await assertRoom(actor, input.roomId);
  try {
    return await prisma.$transaction(async (tx) => {
      const row = await tx.utilityMeter.create({ data: { ...input, installedAt: input.installedAt } });
      await log(tx, actor, "utility.meter.created", "UtilityMeter", row.id, `Mendaftarkan meter ${row.meterNumber} untuk kamar ${room.code}`);
      return row;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new UtilityDomainError("Nomor meter sudah terdaftar untuk kamar dan jenis utilitas tersebut.", 409);
    throw error;
  }
}

export async function createUtilityReading(actor: UtilityActorContext, raw: unknown) {
  const input = utilityReadingSchema.parse(raw);
  const meter = await prisma.utilityMeter.findFirst({
    where: { id: input.utilityMeterId, room: roomScope(actor.organizationId), isActive: true },
    include: { readings: { orderBy: { readingDate: "desc" }, take: 1 } },
  });
  if (!meter) throw new UtilityDomainError("Meter aktif tidak ditemukan pada organisasi ini.", 404);
  const previous = meter.readings[0];
  if (previous && input.readingDate <= previous.readingDate) throw new UtilityDomainError("Tanggal pencatatan harus lebih baru dari pencatatan sebelumnya.", 409);
  const previousValue = previous ? Number(previous.currentValue) : 0;
  if (input.currentValue < previousValue) throw new UtilityDomainError("Angka meter sekarang tidak boleh lebih kecil dari angka sebelumnya.", 400);
  const config = await prisma.roomUtilityConfig.findFirst({
    where: { roomId: meter.roomId, utilityType: meter.utilityType, isActive: true, billingType: "metered" },
    orderBy: { effectiveFrom: "desc" },
  });
  const unitPrice = input.unitPrice ?? (config?.unitPrice ? Number(config.unitPrice) : 0);
  try {
    return await prisma.$transaction(async (tx) => {
      const consumption = input.currentValue - previousValue;
      const row = await tx.utilityReading.create({ data: {
        utilityMeterId: meter.id, readingDate: input.readingDate,
        previousValue: new Prisma.Decimal(previousValue), currentValue: new Prisma.Decimal(input.currentValue),
        consumption: new Prisma.Decimal(consumption), unitPrice: new Prisma.Decimal(unitPrice),
        notes: input.notes, status: "draft",
      }});
      await log(tx, actor, "utility.reading.created", "UtilityReading", row.id, `Mencatat pemakaian meter ${meter.meterNumber}: ${consumption} ${meter.unit}`);
      return row;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new UtilityDomainError("Pencatatan untuk meter dan tanggal tersebut sudah ada.", 409);
    throw error;
  }
}

export async function setUtilityMeterStatus(actor: UtilityActorContext, id: string, isActive: boolean) {
  const meter = await prisma.utilityMeter.findFirst({ where: { id, room: roomScope(actor.organizationId) } });
  if (!meter) throw new UtilityDomainError("Meter tidak ditemukan.", 404);
  await prisma.$transaction(async (tx) => {
    await tx.utilityMeter.update({ where: { id }, data: { isActive } });
    await log(tx, actor, "utility.meter.status_changed", "UtilityMeter", id, `Status meter ${meter.meterNumber} diubah menjadi ${isActive ? "aktif" : "nonaktif"}`);
  });
}

export async function setUtilityConfigStatus(actor: UtilityActorContext, id: string, isActive: boolean) {
  const config = await prisma.roomUtilityConfig.findFirst({ where: { id, room: roomScope(actor.organizationId) } });
  if (!config) throw new UtilityDomainError("Konfigurasi tarif tidak ditemukan.", 404);
  await prisma.$transaction(async (tx) => {
    if (isActive) {
      await tx.roomUtilityConfig.updateMany({
        where: { roomId: config.roomId, utilityType: config.utilityType, isActive: true, NOT: { id } },
        data: { isActive: false, effectiveUntil: config.effectiveFrom },
      });
    }
    await tx.roomUtilityConfig.update({ where: { id }, data: { isActive } });
    await log(tx, actor, "utility.config.status_changed", "RoomUtilityConfig", id, `Status konfigurasi ${config.utilityType} diubah menjadi ${isActive ? "aktif" : "nonaktif"}`);
  });
}

export async function confirmUtilityReading(actor: UtilityActorContext, id: string) {
  const reading = await prisma.utilityReading.findFirst({ where: { id, utilityMeter: { room: roomScope(actor.organizationId) } }, include: { invoiceItem: true, utilityMeter: true } });
  if (!reading) throw new UtilityDomainError("Pencatatan meter tidak ditemukan.", 404);
  if (reading.invoiceItem || reading.status === "invoiced") throw new UtilityDomainError("Pencatatan sudah masuk tagihan dan tidak dapat diubah.", 409);
  if (reading.status !== "draft") throw new UtilityDomainError("Pencatatan bukan berstatus draft.", 409);
  await prisma.$transaction(async (tx) => {
    await tx.utilityReading.update({ where: { id }, data: { status: "confirmed" satisfies UtilityReadingStatus } });
    await log(tx, actor, "utility.reading.confirmed", "UtilityReading", id, `Mengonfirmasi pencatatan meter ${reading.utilityMeter.meterNumber}`);
  });
}
