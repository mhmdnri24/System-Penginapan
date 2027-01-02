import { Prisma, type RentalStatus } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/db.server";
import { generateInitialInvoice } from "../../../modules/billing/services/billing-invoice.server";
import { z } from "zod";

export interface RentalActor {
  organizationId: string;
  userId: string;
  ipAddress?: string;
  userAgent?: string;
}

const rentalInputSchema = z.object({
  rentalCode: z.string().trim().min(1, "Kode sewa wajib diisi.").max(60),
  propertyId: z.string().uuid("Pilih properti yang valid."),
  roomId: z.string().uuid("Pilih kamar yang valid."),
  residentId: z.string().uuid("Pilih penghuni utama yang valid."),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal mulai tidak valid."),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal akhir tidak valid.").optional().or(z.literal("")),
  rentalPrice: z.coerce.number().finite().positive("Harga sewa harus lebih dari nol."),
  depositAmount: z.coerce.number().finite().min(0, "Deposit tidak boleh negatif."),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});

const dateOnly = (value: string) => new Date(`${value}T00:00:00.000Z`);
const dateText = (value: Date | null) => value ? value.toISOString().slice(0, 10) : null;

const rentalInclude = {
  property: { select: { id: true, code: true, name: true, status: true } },
  room: {
    include: {
      roomType: { select: { name: true } },
      floor: { include: { building: { select: { name: true } } } },
    },
  },
  residents: {
    where: { status: "active" as const },
    include: { resident: { select: { id: true, residentCode: true, fullName: true, phone: true } } },
  },
  _count: { select: { invoices: true } },
} satisfies Prisma.RentalInclude;

function actorData(actor: RentalActor) {
  return {
    organizationId: actor.organizationId,
    userId: actor.userId,
    ipAddress: actor.ipAddress ?? null,
    userAgent: actor.userAgent ?? null,
  };
}

async function logRental(
  tx: Prisma.TransactionClient,
  actor: RentalActor,
  action: string,
  rentalId: string,
  description: string,
) {
  await tx.activityLog.create({
    data: {
      ...actorData(actor),
      action,
      entityType: "Rental",
      entityId: rentalId,
      description,
    },
  });
}

function toRentalRecord(r: Prisma.RentalGetPayload<{ include: typeof rentalInclude }>) {
  return {
    id: r.id,
    rentalCode: r.rentalCode,
    status: r.status,
    startDate: dateText(r.startDate)!,
    endDate: dateText(r.endDate),
    rentalPrice: Number(r.rentalPrice),
    depositAmount: Number(r.depositAmount),
    notes: r.notes,
    propertyId: r.propertyId,
    propertyCode: r.property.code,
    propertyName: r.property.name,
    roomId: r.roomId,
    roomCode: r.room.code,
    roomName: r.room.name,
    roomTypeName: r.room.roomType.name,
    buildingName: r.room.floor.building.name,
    resident: r.residents[0]?.resident ?? null,
    invoiceCount: r._count.invoices,
  };
}

export async function listRentals(actor: RentalActor, search = "", status = "all") {
  const allowedStatuses: RentalStatus[] = ["draft", "active", "expired", "terminated", "cancelled"];
  const safeStatus = allowedStatuses.includes(status as RentalStatus) ? status as RentalStatus : "all";
  const where: Prisma.RentalWhereInput = {
    organizationId: actor.organizationId,
    ...(safeStatus !== "all" ? { status: safeStatus } : {}),
    ...(search.trim() ? {
      OR: [
        { rentalCode: { contains: search.trim(), mode: "insensitive" } },
        { property: { name: { contains: search.trim(), mode: "insensitive" } } },
        { room: { code: { contains: search.trim(), mode: "insensitive" } } },
        { residents: { some: { resident: { fullName: { contains: search.trim(), mode: "insensitive" } } } } },
      ],
    } : {}),
  };
  const [rows, total, grouped] = await Promise.all([
    prisma.rental.findMany({ where, include: rentalInclude, orderBy: [{ createdAt: "desc" }], take: 100 }),
    prisma.rental.count({ where }),
    prisma.rental.groupBy({ by: ["status"], where: { organizationId: actor.organizationId }, _count: { _all: true } }),
  ]);
  const count = (s: RentalStatus) => grouped.find((g) => g.status === s)?._count._all ?? 0;
  return {
    items: rows.map(toRentalRecord),
    total,
    statistics: {
      total: grouped.reduce((n, g) => n + g._count._all, 0),
      draft: count("draft"),
      active: count("active"),
      expired: count("expired"),
      terminated: count("terminated"),
      cancelled: count("cancelled"),
    },
  };
}

export async function getRentalFormOptions(actor: RentalActor) {
  const [properties, rooms, residents] = await Promise.all([
    prisma.property.findMany({
      where: { organizationId: actor.organizationId, status: "active" },
      select: { id: true, code: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.room.findMany({
      where: { status: "active", floor: { building: { property: { organizationId: actor.organizationId, status: "active" } } } },
      select: {
        id: true, code: true, name: true, monthlyPrice: true, depositAmount: true, capacity: true,
        floor: { select: { building: { select: { propertyId: true, name: true, property: { select: { name: true } } } } } },
        roomType: { select: { name: true } },
      },
      orderBy: [{ code: "asc" }],
    }),
    prisma.resident.findMany({
      where: { organizationId: actor.organizationId, status: "active" },
      select: { id: true, residentCode: true, fullName: true, phone: true },
      orderBy: { fullName: "asc" },
    }),
  ]);
  return {
    properties,
    rooms: rooms.map((r) => ({
      id: r.id, code: r.code, name: r.name, monthlyPrice: Number(r.monthlyPrice),
      depositAmount: Number(r.depositAmount), capacity: r.capacity,
      propertyId: r.floor.building.propertyId, propertyName: r.floor.building.property.name,
      buildingName: r.floor.building.name, roomTypeName: r.roomType.name,
    })),
    residents,
  };
}

export async function getRentalById(actor: RentalActor, id: string) {
  const row = await prisma.rental.findFirst({
    where: { id, organizationId: actor.organizationId },
    include: {
      ...rentalInclude,
      invoices: { select: { id: true, invoiceNumber: true, invoiceType: true, issueDate: true, dueDate: true, totalAmount: true, paidAmount: true, status: true }, orderBy: { issueDate: "desc" } },
    },
  });
  if (!row) throw new Response("Data sewa tidak ditemukan.", { status: 404 });
  return {
    ...toRentalRecord(row),
    residents: row.residents.map((link) => ({ ...link.resident, isPrimary: link.isPrimary })),
    invoices: row.invoices.map((invoice) => ({
      ...invoice, issueDate: dateText(invoice.issueDate), dueDate: dateText(invoice.dueDate),
      totalAmount: Number(invoice.totalAmount), paidAmount: Number(invoice.paidAmount),
    })),
  };
}

export async function saveRental(actor: RentalActor, rawInput: unknown, rentalId?: string) {
  const input = rentalInputSchema.parse(rawInput);
  const start = dateOnly(input.startDate);
  const end = input.endDate ? dateOnly(input.endDate) : null;
  if (
    !Number.isFinite(start.getTime()) ||
    dateText(start) !== input.startDate ||
    (end && (!Number.isFinite(end.getTime()) || dateText(end) !== input.endDate))
  ) {
    throw new Error("Tanggal sewa tidak valid.");
  }
  if (end && end <= start) throw new Error("Tanggal akhir sewa harus setelah tanggal mulai.");

  const [property, room, resident] = await Promise.all([
    prisma.property.findFirst({ where: { id: input.propertyId, organizationId: actor.organizationId, status: "active" } }),
    prisma.room.findFirst({
      where: { id: input.roomId, status: "active", floor: { building: { property: { id: input.propertyId, organizationId: actor.organizationId, status: "active" } } } },
    }),
    prisma.resident.findFirst({ where: { id: input.residentId, organizationId: actor.organizationId, status: "active" } }),
  ]);
  if (!property || !room || !resident) throw new Error("Properti, kamar, atau penghuni tidak aktif atau tidak sesuai organisasi.");
  if (rentalId) {
    const existing = await prisma.rental.findFirst({ where: { id: rentalId, organizationId: actor.organizationId } });
    if (!existing) throw new Response("Data sewa tidak ditemukan.", { status: 404 });
    if (existing.status !== "draft") throw new Error("Hanya sewa berstatus draft yang dapat diubah.");
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const data = {
        propertyId: property.id,
        roomId: room.id,
        rentalCode: input.rentalCode,
        startDate: start,
        endDate: end,
        rentalPrice: new Prisma.Decimal(input.rentalPrice),
        depositAmount: new Prisma.Decimal(input.depositAmount),
        notes: input.notes || null,
      };
      const rental = rentalId
        ? await tx.rental.update({ where: { id: rentalId }, data })
        : await tx.rental.create({ data: { ...data, organizationId: actor.organizationId } });
      await tx.rentalResident.upsert({
        where: { rentalId_residentId: { rentalId: rental.id, residentId: resident.id } },
        create: { rentalId: rental.id, residentId: resident.id, isPrimary: true, status: "active" },
        update: { isPrimary: true, status: "active", leftAt: null },
      });
      await tx.rentalResident.updateMany({
        where: { rentalId: rental.id, residentId: { not: resident.id }, status: "active" },
        data: { status: "inactive", isPrimary: false, leftAt: new Date() },
      });
      await logRental(tx, actor, rentalId ? "rental.updated" : "rental.created", rental.id,
        `${rentalId ? "Memperbarui" : "Membuat"} draft sewa ${rental.rentalCode}`);
      return rental;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new Error("Kode sewa sudah digunakan pada organisasi ini.");
    }
    throw error;
  }
}

export async function activateRental(actor: RentalActor, rentalId: string) {
  const current = await prisma.rental.findFirst({
    where: { id: rentalId, organizationId: actor.organizationId },
    select: { id: true, status: true, rentalCode: true },
  });
  if (!current) throw new Response("Data sewa tidak ditemukan.", { status: 404 });

  if (current.status === "draft") {
    await prisma.$transaction(async (tx) => {
      const rental = await tx.rental.findUnique({
        where: { id: rentalId },
        include: {
          property: { select: { id: true, status: true } },
          room: { select: { id: true, status: true, capacity: true } },
          residents: { where: { status: "active" }, include: { resident: { select: { status: true } } } },
        },
      });
      if (!rental || rental.organizationId !== actor.organizationId) throw new Response("Data sewa tidak ditemukan.", { status: 404 });
      if (rental.status !== "draft") throw new Error("Status sewa berubah. Muat ulang halaman.");
      if (rental.property.status !== "active" || rental.room.status !== "active") throw new Error("Properti dan kamar harus aktif.");
      const primary = rental.residents.filter((link) => link.isPrimary && link.resident.status === "active");
      if (primary.length !== 1) throw new Error("Sewa harus memiliki tepat satu penghuni utama yang aktif.");
      const occupiedRentals = await tx.rental.findMany({
        where: {
          id: { not: rental.id },
          roomId: rental.roomId,
          status: "active",
          startDate: { lt: rental.endDate ?? new Date("9999-12-31T00:00:00.000Z") },
          OR: [{ endDate: null }, { endDate: { gt: rental.startDate } }],
        },
        select: { residents: { where: { status: "active" }, select: { id: true } } },
      });
      const occupiedResidents = occupiedRentals.reduce((sum, item) => sum + item.residents.length, 0);
      const requestedResidents = rental.residents.filter((link) => link.status === "active" && link.resident.status === "active").length;
      if (occupiedResidents + requestedResidents > rental.room.capacity) {
        throw new Error("Kapasitas kamar tidak mencukupi untuk periode sewa ini.");
      }
      await tx.rental.update({ where: { id: rentalId }, data: { status: "active" } });
      await logRental(tx, actor, "rental.activated", rentalId, `Mengaktifkan sewa ${rental.rentalCode}`);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } else if (current.status !== "active") {
    throw new Error("Hanya sewa draft yang dapat diaktifkan.");
  }

  // Deliberately outside the status transaction: if billing fails, activation remains
  // visible and this action can safely be retried. Billing Engine is idempotent.
  const invoice = await generateInitialInvoice(rentalId);
  return { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, status: invoice.status };
}

export async function getRentalActivity(actor: RentalActor, rentalId: string) {
  return prisma.activityLog.findMany({
    where: { organizationId: actor.organizationId, entityType: "Rental", entityId: rentalId },
    orderBy: { createdAt: "desc" },
    take: 25,
    include: { user: { select: { name: true } } },
  });
}

export async function cancelDraftRental(actor: RentalActor, rentalId: string) {
  const rental = await prisma.rental.findFirst({
    where: { id: rentalId, organizationId: actor.organizationId },
    select: { id: true, rentalCode: true, status: true },
  });
  if (!rental) throw new Response("Data sewa tidak ditemukan.", { status: 404 });
  if (rental.status !== "draft") throw new Error("Hanya draft yang dapat dibatalkan.");
  await prisma.$transaction(async (tx) => {
    await tx.rental.update({ where: { id: rentalId }, data: { status: "cancelled" } });
    await logRental(tx, actor, "rental.cancelled", rentalId, `Membatalkan draft sewa ${rental.rentalCode}`);
  });
}
