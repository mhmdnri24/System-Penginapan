import { Prisma, type RoomStatus } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/db.server";
import { roomListQuerySchema, roomSchema } from "../schemas/room-schema";
import { RoomDomainError, type RoomActorContext, type RoomFormOptions, type RoomRecord } from "../types/room-types";

const include = {
  roomType: true,
  floor: { include: { building: { include: { property: true } } } },
} satisfies Prisma.RoomInclude;

const scope = (organizationId: string): Prisma.RoomWhereInput => ({
  floor: { building: { property: { organizationId } } },
});

const floorLabel = (f: { name: string | null; floorNumber: number }) => f.name || `Lantai ${f.floorNumber}`;

function toRecord(r: Prisma.RoomGetPayload<{ include: typeof include }>): RoomRecord {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    capacity: r.capacity,
    monthlyPrice: Number(r.monthlyPrice),
    depositAmount: Number(r.depositAmount),
    status: r.status,
    floorId: r.floorId,
    roomTypeId: r.roomTypeId,
    roomTypeName: r.roomType.name,
    floorLabel: floorLabel(r.floor),
    buildingName: r.floor.building.name,
    propertyName: r.floor.building.property.name,
  };
}

function logActivity(
  tx: Prisma.TransactionClient,
  actor: RoomActorContext,
  action: string,
  entityId: string,
  description: string,
) {
  return tx.activityLog.create({
    data: {
      organizationId: actor.organizationId,
      userId: actor.userId,
      action,
      entityType: "Room",
      entityId,
      description,
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    },
  });
}

const duplicate = (code: string) =>
  new RoomDomainError("DUPLICATE_CODE", `Kode kamar "${code}" sudah dipakai di lantai ini.`, 409);

const isPrismaError = (err: unknown, code: string) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;

// lantai dan tipe kamar harus milik organisasi ini dan satu properti
async function assertRelations(actor: RoomActorContext, floorId: string, roomTypeId: string) {
  const floor = await prisma.floor.findFirst({
    where: { id: floorId, building: { property: { organizationId: actor.organizationId } } },
    select: { building: { select: { propertyId: true } } },
  });
  const type = floor
    ? await prisma.roomType.findFirst({ where: { id: roomTypeId, propertyId: floor.building.propertyId } })
    : null;
  if (!type) {
    throw new RoomDomainError("VALIDATION_ERROR", "Lantai dan tipe kamar harus dari properti yang sama.", 400);
  }
}

export async function listRooms(actor: RoomActorContext, rawQuery: unknown) {
  const query = roomListQuerySchema.parse(rawQuery);
  const base = scope(actor.organizationId);
  const contains = { contains: query.search, mode: "insensitive" as const };
  const where: Prisma.RoomWhereInput = {
    ...base,
    ...(query.status !== "all" ? { status: query.status } : {}),
    ...(query.search
      ? { OR: [{ code: contains }, { name: contains }, { roomType: { name: contains } }] }
      : {}),
  };

  const [rows, total, groups] = await Promise.all([
    prisma.room.findMany({
      where,
      include,
      orderBy: { [query.sortBy]: query.sortDir },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.room.count({ where }),
    prisma.room.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
  ]);

  const count = (s: RoomStatus) => groups.find((g) => g.status === s)?._count._all ?? 0;

  return {
    items: rows.map(toRecord),
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    statistics: {
      total: count("active") + count("maintenance") + count("inactive"),
      active: count("active"),
      maintenance: count("maintenance"),
      inactive: count("inactive"),
    },
  };
}

export async function getRoomById(actor: RoomActorContext, id: string) {
  const room = await prisma.room.findFirst({ where: { id, ...scope(actor.organizationId) }, include });
  if (!room) throw new RoomDomainError("NOT_FOUND", "Kamar tidak ditemukan.", 404);
  return toRecord(room);
}

export async function getRoomFormOptions(actor: RoomActorContext): Promise<RoomFormOptions> {
  const property = { organizationId: actor.organizationId };
  const [floors, roomTypes] = await Promise.all([
    prisma.floor.findMany({
      where: { building: { property } },
      include: { building: { include: { property: true } } },
      orderBy: [{ building: { name: "asc" } }, { floorNumber: "asc" }],
    }),
    prisma.roomType.findMany({ where: { property }, orderBy: { name: "asc" } }),
  ]);

  return {
    floors: floors.map((f) => ({
      id: f.id,
      label: `${f.building.name} · ${floorLabel(f)}`,
      propertyId: f.building.propertyId,
      propertyName: f.building.property.name,
    })),
    roomTypes: roomTypes.map(({ id, name, propertyId }) => ({ id, name, propertyId })),
  };
}

export async function saveRoom(actor: RoomActorContext, rawInput: unknown, roomId?: string) {
  const input = roomSchema.parse(rawInput);
  if (roomId) await getRoomById(actor, roomId);
  await assertRelations(actor, input.floorId, input.roomTypeId);

  try {
    return await prisma.$transaction(async (tx) => {
      const room = roomId
        ? await tx.room.update({ where: { id: roomId }, data: input })
        : await tx.room.create({ data: input });
      await logActivity(
        tx, actor,
        roomId ? "room.updated" : "room.created",
        room.id,
        `${roomId ? "Memperbarui" : "Membuat"} kamar ${room.code}`,
      );
      return room;
    });
  } catch (err) {
    if (isPrismaError(err, "P2002")) throw duplicate(input.code);
    throw err;
  }
}

export async function setRoomStatus(actor: RoomActorContext, id: string, status: RoomStatus) {
  const room = await getRoomById(actor, id);
  await prisma.$transaction(async (tx) => {
    await tx.room.update({ where: { id }, data: { status } });
    await logActivity(tx, actor, "room.status_changed", id, `Status kamar ${room.code}: ${room.status} → ${status}`);
  });
}

export async function deleteRoomSafely(actor: RoomActorContext, id: string) {
  const room = await prisma.room.findFirst({
    where: { id, ...scope(actor.organizationId) },
    include: {
      _count: { select: { rentals: true, utilityConfigs: true, utilityMeters: true, lockAssignments: true } },
    },
  });
  if (!room) throw new RoomDomainError("NOT_FOUND", "Kamar tidak ditemukan.", 404);

  const blocked = new RoomDomainError(
    "HAS_DEPENDENCIES",
    "Kamar punya data terkait. Nonaktifkan saja, jangan dihapus.",
    409,
  );
  if (Object.values(room._count).some((n) => n > 0)) throw blocked;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.room.delete({ where: { id } });
      await logActivity(tx, actor, "room.deleted", id, `Menghapus kamar ${room.code}`);
    });
  } catch (err) {
    if (isPrismaError(err, "P2003")) throw blocked;
    throw err;
  }
}

export function getRoomActivityLogs(actor: RoomActorContext, id: string) {
  return prisma.activityLog.findMany({
    where: { organizationId: actor.organizationId, entityType: "Room", entityId: id },
    orderBy: { createdAt: "desc" },
    take: 25,
    include: { user: { select: { name: true } } },
  });
}