import { Prisma, type ResidentStatus } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/db.server";
import { residentListQuerySchema, residentSchema } from "../schemas/resident-schema";
import { ResidentDomainError, type ResidentActorContext, type ResidentRecord } from "../types/resident-types";

const activeRental = { status: "active", rental: { status: "active" } } satisfies Prisma.RentalResidentWhereInput;

const include = {
  rentalLinks: { where: activeRental, take: 1, include: { rental: { include: { room: true } } } },
} satisfies Prisma.ResidentInclude;

function toRecord(r: Prisma.ResidentGetPayload<{ include: typeof include }>): ResidentRecord {
  return {
    id: r.id,
    residentCode: r.residentCode,
    fullName: r.fullName,
    nik: r.nik,
    phone: r.phone,
    email: r.email,
    emergencyName: r.emergencyName,
    emergencyPhone: r.emergencyPhone,
    status: r.status,
    currentRoom: r.rentalLinks[0]?.rental.room.code ?? null,
  };
}

function logActivity(
  tx: Prisma.TransactionClient,
  actor: ResidentActorContext,
  action: string,
  entityId: string,
  description: string,
) {
  return tx.activityLog.create({
    data: {
      organizationId: actor.organizationId,
      userId: actor.userId,
      action,
      entityType: "Resident",
      entityId,
      description,
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    },
  });
}

const isPrismaError = (err: unknown, code: string) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;

export async function listResidents(actor: ResidentActorContext, rawQuery: unknown) {
  const query = residentListQuerySchema.parse(rawQuery);
  const base = { organizationId: actor.organizationId };
  const contains = { contains: query.search, mode: "insensitive" as const };
  const where: Prisma.ResidentWhereInput = {
    ...base,
    ...(query.status !== "all" ? { status: query.status } : {}),
    ...(query.search
      ? { OR: [{ residentCode: contains }, { fullName: contains }, { phone: contains }, { email: contains }] }
      : {}),
  };

  const [rows, total, all, active, renting] = await Promise.all([
    prisma.resident.findMany({
      where,
      include,
      orderBy: { [query.sortBy]: query.sortDir },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.resident.count({ where }),
    prisma.resident.count({ where: base }),
    prisma.resident.count({ where: { ...base, status: "active" } }),
    prisma.resident.count({ where: { ...base, rentalLinks: { some: activeRental } } }),
  ]);

  return {
    // NIK disamarkan di server supaya tidak ikut terkirim utuh ke daftar
    items: rows.map(toRecord).map((r) => ({ ...r, nik: r.nik ? `••••••••••••${r.nik.slice(-4)}` : null })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    statistics: { total: all, active, inactive: all - active, renting },
  };
}

export async function getResidentById(actor: ResidentActorContext, id: string) {
  const resident = await prisma.resident.findFirst({
    where: { id, organizationId: actor.organizationId },
    include,
  });
  if (!resident) throw new ResidentDomainError("NOT_FOUND", "Penghuni tidak ditemukan.", 404);
  return toRecord(resident);
}

export async function saveResident(actor: ResidentActorContext, rawInput: unknown, id?: string) {
  const input = residentSchema.parse(rawInput);
  if (id) await getResidentById(actor, id);

  try {
    return await prisma.$transaction(async (tx) => {
      const resident = id
        ? await tx.resident.update({ where: { id }, data: input })
        : await tx.resident.create({ data: { ...input, organizationId: actor.organizationId } });
      await logActivity(
        tx, actor,
        id ? "resident.updated" : "resident.created",
        resident.id,
        `${id ? "Memperbarui" : "Menambah"} penghuni ${resident.residentCode}`,
      );
      return resident;
    });
  } catch (err) {
    if (isPrismaError(err, "P2002")) {
      throw new ResidentDomainError("DUPLICATE", "Kode penghuni atau NIK sudah terdaftar.", 409);
    }
    throw err;
  }
}

export async function setResidentStatus(actor: ResidentActorContext, id: string, status: ResidentStatus) {
  const resident = await getResidentById(actor, id);
  if (status === "inactive" && resident.currentRoom) {
    throw new ResidentDomainError("HAS_DEPENDENCIES", "Penghuni masih punya sewa aktif.", 409);
  }
  await prisma.$transaction(async (tx) => {
    await tx.resident.update({ where: { id }, data: { status } });
    await logActivity(tx, actor, "resident.status_changed", id, `Status ${resident.residentCode} menjadi ${status}`);
  });
}

export async function deleteResidentSafely(actor: ResidentActorContext, id: string) {
  const resident = await prisma.resident.findFirst({
    where: { id, organizationId: actor.organizationId },
    include: { _count: { select: { rentalLinks: true, payments: true, accessGrants: true } } },
  });
  if (!resident) throw new ResidentDomainError("NOT_FOUND", "Penghuni tidak ditemukan.", 404);

  if (Object.values(resident._count).some((n) => n > 0)) {
    throw new ResidentDomainError(
      "HAS_DEPENDENCIES",
      "Penghuni punya riwayat sewa atau pembayaran. Nonaktifkan saja.",
      409,
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.resident.delete({ where: { id } });
    await logActivity(tx, actor, "resident.deleted", id, `Menghapus penghuni ${resident.residentCode}`);
  });
}

export function getResidentActivityLogs(actor: ResidentActorContext, id: string) {
  return prisma.activityLog.findMany({
    where: { organizationId: actor.organizationId, entityType: "Resident", entityId: id },
    orderBy: { createdAt: "desc" },
    take: 25,
    include: { user: { select: { name: true } } },
  });
}