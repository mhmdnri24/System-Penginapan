import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/db.server";
import { z } from "zod";

export type StructureKind = "buildings" | "floors" | "room-types";
export class StructureError extends Error {
  constructor(message: string, public status = 400) { super(message); this.name = "StructureError"; }
}
const schemas = {
  buildings: z.object({ propertyId: z.string().uuid("Properti wajib dipilih"), code: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/, "Kode hanya boleh huruf, angka, '-' atau '_'"), name: z.string().trim().min(2).max(150) }),
  floors: z.object({ buildingId: z.string().uuid("Gedung wajib dipilih"), floorNumber: z.coerce.number().int().min(-5).max(200), name: z.string().trim().max(100).optional().transform(v => v || null) }),
  "room-types": z.object({ propertyId: z.string().uuid("Properti wajib dipilih"), name: z.string().trim().min(2).max(100), description: z.string().trim().max(500).optional().transform(v => v || null) }),
};
const meta = {
  buildings: { title: "Gedung", singular: "Gedung", permission: "buildings", entity: "Building" },
  floors: { title: "Lantai", singular: "Lantai", permission: "floors", entity: "Floor" },
  "room-types": { title: "Tipe Kamar", singular: "Tipe Kamar", permission: "room_types", entity: "RoomType" },
} as const;
const db = prisma as any;

function scope(kind: StructureKind, organizationId: string) {
  if (kind === "buildings") return { property: { organizationId } };
  if (kind === "floors") return { building: { property: { organizationId } } };
  return { property: { organizationId } };
}
function whereFor(kind: StructureKind, organizationId: string, id?: string) {
  return { ...scope(kind, organizationId), ...(id ? { id } : {}) };
}
export async function getStructureOptions(organizationId: string) {
  const [properties, buildings] = await Promise.all([
    prisma.property.findMany({ where: { organizationId }, select: { id: true, code: true, name: true }, orderBy: { name: "asc" } }),
    prisma.building.findMany({ where: { property: { organizationId } }, select: { id: true, code: true, name: true, propertyId: true, property: { select: { name: true } } }, orderBy: [{ property: { name: "asc" } }, { name: "asc" }] }),
  ]);
  return { properties, buildings: buildings.map(b => ({ id: b.id, label: `${b.property.name} · ${b.code} — ${b.name}`, propertyId: b.propertyId })) };
}
export type StructureFilters = {
  search: string;
  usage: "all" | "used" | "empty";
  sortBy: "name" | "code" | "createdAt";
  sortDir: "asc" | "desc";
  page: number;
  pageSize: number;
};

export type StructureItem = {
  id: string;
  primary: string;
  name: string;
  subtitle: string;
  parent: string;
  parentId: string;
  detail: string;
  childCount: number;
  createdAt: string;
  editValues: Record<string, string | number>;
};

export type StructureListResult = {
  items: StructureItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statistics: {
    totalItems: number;
    usedItems: number;
    emptyItems: number;
    totalChildren: number;
    parentCount: number;
  };
};

const listQuerySchema = z.object({
  search: z.string().trim().default(""),
  usage: z.enum(["all", "used", "empty"]).default("all"),
  sortBy: z.enum(["name", "code", "createdAt"]).default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().refine(v => [8, 16, 32].includes(v), { message: "Invalid pageSize" }).catch(8),
});

export async function listStructures(
  kind: StructureKind,
  organizationId: string,
  rawQuery: unknown = {},
): Promise<StructureListResult> {
  const query = listQuerySchema.parse(typeof rawQuery === "string" ? { search: rawQuery } : rawQuery);
  const contains = { contains: query.search, mode: "insensitive" as const };
  const baseWhere: any = { ...scope(kind, organizationId) };
  const childRelation = kind === "buildings" ? "floors" : "rooms";
  const where: any = { ...baseWhere };

  if (query.usage === "used") where[childRelation] = { some: {} };
  if (query.usage === "empty") where[childRelation] = { none: {} };

  if (query.search) {
    if (kind === "buildings") where.OR = [{ code: contains }, { name: contains }, { property: { name: contains } }];
    if (kind === "floors") where.OR = [{ name: contains }, { building: { name: contains } }, { building: { code: contains } }];
    if (kind === "room-types") where.OR = [{ name: contains }, { description: contains }, { property: { name: contains } }];
  }

  const dir = query.sortDir;
  const orderBy =
    kind === "buildings"
      ? query.sortBy === "code" ? { code: dir } : query.sortBy === "name" ? { name: dir } : { createdAt: dir }
      : kind === "floors"
        ? query.sortBy === "code" ? { floorNumber: dir } : query.sortBy === "name" ? { name: dir } : { createdAt: dir }
        : query.sortBy === "name" || query.sortBy === "code" ? { name: dir } : { createdAt: dir };

  const model = db[modelName(kind)];
  const include =
    kind === "buildings"
      ? { property: { select: { id: true, code: true, name: true } }, _count: { select: { floors: true } } }
      : kind === "floors"
        ? { building: { include: { property: { select: { id: true, code: true, name: true } } } }, _count: { select: { rooms: true } } }
        : { property: { select: { id: true, code: true, name: true } }, _count: { select: { rooms: true } } };

  const [total, rows, totalItems, usedItems, totalChildren, parentCount] = await Promise.all([
    model.count({ where }),
    model.findMany({
      where,
      include,
      orderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    model.count({ where: baseWhere }),
    model.count({ where: { ...baseWhere, [childRelation]: { some: {} } } }),
    kind === "buildings"
      ? prisma.floor.count({ where: { building: { property: { organizationId } } } })
      : kind === "floors"
        ? prisma.room.count({ where: { floor: { building: { property: { organizationId } } } } })
        : prisma.room.count({ where: { roomType: { property: { organizationId } } } }),
    kind === "floors"
      ? prisma.building.count({ where: { property: { organizationId } } })
      : prisma.property.count({ where: { organizationId } }),
  ]);

  const items: StructureItem[] = rows.map((r: any) =>
    kind === "buildings"
      ? {
          id: r.id,
          primary: r.code,
          name: r.name,
          subtitle: r.property.code,
          parent: r.property.name,
          parentId: r.property.id,
          detail: `${r._count.floors} lantai`,
          childCount: r._count.floors,
          createdAt: r.createdAt.toISOString(),
          editValues: { propertyId: r.propertyId, code: r.code, name: r.name },
        }
      : kind === "floors"
        ? {
            id: r.id,
            primary: `Lt. ${r.floorNumber}`,
            name: r.name || `Lantai ${r.floorNumber}`,
            subtitle: `Nomor lantai ${r.floorNumber}`,
            parent: `${r.building.property.name} · ${r.building.name}`,
            parentId: r.building.id,
            detail: `${r._count.rooms} kamar`,
            childCount: r._count.rooms,
            createdAt: r.createdAt.toISOString(),
            editValues: { buildingId: r.buildingId, floorNumber: r.floorNumber, name: r.name || "" },
          }
        : {
            id: r.id,
            primary: r.name,
            name: r.name,
            subtitle: r.description || "Tanpa deskripsi",
            parent: r.property.name,
            parentId: r.property.id,
            detail: `${r._count.rooms} kamar`,
            childCount: r._count.rooms,
            createdAt: r.createdAt.toISOString(),
            editValues: { propertyId: r.propertyId, name: r.name, description: r.description || "" },
          },
  );

  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    statistics: {
      totalItems,
      usedItems,
      emptyItems: Math.max(0, totalItems - usedItems),
      totalChildren,
      parentCount,
    },
  };
}
export async function saveStructure(kind: StructureKind, organizationId: string, userId: string, raw: unknown, id?: string, requestMeta?: { ipAddress?: string; userAgent?: string }) {
  let input: Record<string, unknown>;
  try { input = schemas[kind].parse(raw) as Record<string, unknown>; }
  catch (error) { if (error instanceof z.ZodError) throw new StructureError(error.issues[0]?.message ?? "Data tidak valid.", 400); throw error; }
  if (id && !(await db[modelName(kind)].findFirst({ where: whereFor(kind, organizationId, id), select: { id: true } }))) throw new StructureError("Data tidak ditemukan.", 404);
  if (kind === "floors") {
    const parent = await prisma.building.findFirst({ where: { id: (input as any).buildingId, property: { organizationId } }, select: { id: true } });
    if (!parent) throw new StructureError("Gedung tidak ditemukan pada organisasi aktif.", 404);
  } else {
    const parent = await prisma.property.findFirst({ where: { id: (input as any).propertyId, organizationId }, select: { id: true } });
    if (!parent) throw new StructureError("Properti tidak ditemukan pada organisasi aktif.", 404);
  }
  try {
    return await prisma.$transaction(async tx => {
      const model = (tx as any)[modelName(kind)];
      const saved = id ? await model.update({ where: { id }, data: input }) : await model.create({ data: input });
      await tx.activityLog.create({ data: { organizationId, userId, action: `${kind}.${id ? "updated" : "created"}`, entityType: meta[kind].entity, entityId: saved.id, description: `${id ? "Memperbarui" : "Membuat"} ${meta[kind].singular.toLowerCase()} ${saved.name || saved.code || saved.floorNumber}`, ipAddress: requestMeta?.ipAddress ?? null, userAgent: requestMeta?.userAgent ?? null } });
      return saved;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new StructureError("Data dengan kode, nama, atau nomor tersebut sudah digunakan pada induknya.", 409);
    throw error;
  }
}
function modelName(kind: StructureKind) { return kind === "buildings" ? "building" : kind === "floors" ? "floor" : "roomType"; }
export async function deleteStructure(kind: StructureKind, organizationId: string, userId: string, id: string, requestMeta?: { ipAddress?: string; userAgent?: string }) {
  const model = db[modelName(kind)];
  const row = await model.findFirst({ where: whereFor(kind, organizationId, id), include: { _count: { select: kind === "buildings" ? { floors: true } : kind === "floors" ? { rooms: true } : { rooms: true } } } });
  if (!row) throw new StructureError("Data tidak ditemukan.", 404);
  const dependencies = kind === "buildings" ? row._count.floors : row._count.rooms;
  if (dependencies > 0) throw new StructureError(kind === "buildings" ? "Gedung masih memiliki lantai. Hapus atau pindahkan lantai terlebih dahulu." : kind === "floors" ? "Lantai masih memiliki kamar. Pindahkan atau hapus kamar terlebih dahulu." : "Tipe kamar masih digunakan oleh kamar. Ubah tipe kamar terkait terlebih dahulu.", 409);
  await prisma.$transaction(async tx => {
    await (tx as any)[modelName(kind)].delete({ where: { id } });
    await tx.activityLog.create({ data: { organizationId, userId, action: `${kind}.deleted`, entityType: meta[kind].entity, entityId: id, description: `Menghapus ${meta[kind].singular.toLowerCase()}`, ipAddress: requestMeta?.ipAddress ?? null, userAgent: requestMeta?.userAgent ?? null } });
  });
}
export async function ensureStructurePermissions() {
 const permissions = [
  ["buildings.view","buildings","Lihat Gedung"],["buildings.create","buildings","Tambah Gedung"],["buildings.update","buildings","Ubah Gedung"],["buildings.delete","buildings","Hapus Gedung"],
  ["floors.view","floors","Lihat Lantai"],["floors.create","floors","Tambah Lantai"],["floors.update","floors","Ubah Lantai"],["floors.delete","floors","Hapus Lantai"],
  ["room_types.view","room_types","Lihat Tipe Kamar"],["room_types.create","room_types","Tambah Tipe Kamar"],["room_types.update","room_types","Ubah Tipe Kamar"],["room_types.delete","room_types","Hapus Tipe Kamar"],
 ] as const;
 await Promise.all(permissions.map(([code,module,name]) => prisma.permission.upsert({ where: { code }, update: { module,name }, create: { code,module,name } })));
}
export function structureMeta(kind: StructureKind) { return meta[kind]; }
