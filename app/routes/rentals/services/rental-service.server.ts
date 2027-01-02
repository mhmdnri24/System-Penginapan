import { randomUUID } from "node:crypto";
import { Prisma, type RentalStatus } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/db.server";
import { generateInitialInvoice } from "../../../modules/billing/services/billing-invoice.server";
import { formatDateOnly, parseDateOnly, todayInTimezone, toDatabaseDate } from "../../../modules/billing/services/billing-calendar.server";
import { terminationBillingPeriodStart } from "./rental-termination-calculation";
import { calculateRoomAvailability } from "./rental-room-availability";
import { calculateFinalCycleRentCharge, type RoundingMode } from "../../../modules/billing/services/billing-pricing.server";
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
    orderBy: [{ isPrimary: "desc" }, { joinedAt: "asc" }],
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
  metadata?: Prisma.InputJsonValue,
) {
  await tx.activityLog.create({
    data: {
      ...actorData(actor),
      action,
      entityType: "Rental",
      entityId: rentalId,
      description,
      ...(metadata ? { metadata } : {}),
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

  const roomIds = rooms.map((room) => room.id);
  const activeRentals = roomIds.length
    ? await prisma.rental.findMany({
        where: { organizationId: actor.organizationId, status: "active", roomId: { in: roomIds } },
        select: {
          roomId: true,
          startDate: true,
          endDate: true,
          residents: { where: { status: "active" }, select: { id: true } },
        },
      })
    : [];
  const occupancyByRoom = new Map<string, { startDate: string; endDate: string | null; occupiedResidents: number }[]>();
  for (const rental of activeRentals) {
    const periods = occupancyByRoom.get(rental.roomId) ?? [];
    periods.push({
      startDate: dateText(rental.startDate)!,
      endDate: dateText(rental.endDate),
      occupiedResidents: rental.residents.length,
    });
    occupancyByRoom.set(rental.roomId, periods);
  }

  return {
    properties,
    rooms: rooms.map((r) => ({
      id: r.id, code: r.code, name: r.name, monthlyPrice: Number(r.monthlyPrice),
      depositAmount: Number(r.depositAmount), capacity: r.capacity,
      propertyId: r.floor.building.propertyId, propertyName: r.floor.building.property.name,
      buildingName: r.floor.building.name, roomTypeName: r.roomType.name,
      occupancyPeriods: occupancyByRoom.get(r.id) ?? [],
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
  if (room.monthlyPrice.lessThanOrEqualTo(0)) throw new Error("Harga bulanan kamar harus diatur lebih dari nol sebelum membuat sewa.");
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
        rentalPrice: room.monthlyPrice,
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
        select: {
          startDate: true,
          endDate: true,
          residents: { where: { status: "active" }, select: { id: true } },
        },
      });
      const requestedResidents = rental.residents.filter((link) => link.status === "active" && link.resident.status === "active").length;
      const availability = calculateRoomAvailability(
        occupiedRentals.map((item) => ({
          startDate: dateText(item.startDate)!,
          endDate: dateText(item.endDate),
          occupiedResidents: item.residents.length,
        })),
        dateText(rental.startDate)!,
        dateText(rental.endDate) ?? "",
        rental.room.capacity,
        requestedResidents,
      );
      if (!availability?.available) {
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


const terminationSchema = z.object({
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal efektif terminasi tidak valid."),
  reason: z.string().trim().min(5, "Alasan terminasi minimal 5 karakter.").max(500, "Alasan terminasi maksimal 500 karakter."),
});

function rentalRoundingMode(snapshot: unknown): RoundingMode {
  if (snapshot && typeof snapshot === "object" && "roundingMode" in snapshot) {
    const mode = (snapshot as { roundingMode?: unknown }).roundingMode;
    if (mode === "HALF_UP" || mode === "HALF_EVEN" || mode === "FLOOR" || mode === "CEIL") return mode;
  }
  return "HALF_UP";
}

/**
 * Terminates an active rental and creates a final prorated rent invoice when the
 * current billing cycle has not already been invoiced. Existing invoices are
 * never rewritten; overlapping billing periods must be reconciled first.
 */
export async function terminateRental(actor: RentalActor, rentalId: string, rawInput: unknown) {
  const input = terminationSchema.parse(rawInput);
  const effectiveDate = parseDateOnly(input.effectiveDate);
  if (formatDateOnly(effectiveDate) !== input.effectiveDate) {
    throw new Error("Tanggal efektif terminasi tidak valid.");
  }
  if (input.effectiveDate > todayInTimezone("Asia/Jakarta")) {
    throw new Error("Tanggal terminasi tidak boleh berada di masa depan.");
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "rentals" WHERE "id" = ${rentalId}::uuid FOR UPDATE`;
    const rental = await tx.rental.findFirst({
      where: { id: rentalId, organizationId: actor.organizationId },
      include: {
        property: { include: { settings: true } },
        invoices: {
          select: { id: true, invoiceNumber: true, periodStart: true, periodEndExclusive: true, status: true },
        },
      },
    });
    if (!rental) throw new Response("Data sewa tidak ditemukan.", { status: 404 });
    if (rental.status !== "active") throw new Error("Hanya sewa aktif yang dapat diakhiri.");
    if (effectiveDate <= rental.startDate) throw new Error("Tanggal terminasi harus setelah tanggal mulai sewa.");
    if (rental.endDate && effectiveDate > rental.endDate) {
      throw new Error("Tanggal terminasi tidak boleh melewati tanggal akhir kontrak.");
    }

    const [activeGrants, activeCredentials] = await Promise.all([
      tx.accessGrant.count({ where: { rentalId, status: { in: ["active", "pending"] } } }),
      tx.lockCredential.count({
        where: {
          status: { in: ["active", "pending"] },
          accessGrant: { rentalId },
          lockDevice: { account: { organizationId: actor.organizationId } },
        },
      }),
    ]);
    if (activeGrants > 0 || activeCredentials > 0) {
      throw new Error("Masih ada akses Smart Lock aktif. Cabut PIN/credential penghuni melalui modul Smart Lock terlebih dahulu, lalu ulangi terminasi.");
    }

    const anchorDay = rental.billingAnchorDay || rental.property.settings?.billingAnchorDay || 28;
    const periodStart = parseDateOnly(terminationBillingPeriodStart(rental.startDate, effectiveDate, anchorDay));

    let finalInvoiceNumber: string | null = null;
    if (effectiveDate > periodStart) {
      const overlapping = rental.invoices.filter((invoice) =>
        (!invoice.periodStart || !invoice.periodEndExclusive) ||
        (invoice.periodStart < effectiveDate && invoice.periodEndExclusive > periodStart)
      );
      if (overlapping.length) {
        throw new Error(
          `Terminasi belum dapat diproses karena periode tagihan berjalan sudah memiliki invoice (${overlapping.map((invoice) => invoice.invoiceNumber).join(", ")}). Selesaikan penyesuaian tagihan melalui modul Tagihan terlebih dahulu; invoice yang sudah diterbitkan tidak akan diubah otomatis.`
        );
      }

      const calculation = calculateFinalCycleRentCharge({
        monthlyRent: rental.rentalPrice.toString(),
        periodStart,
        periodEndExclusive: effectiveDate,
        billingAnchorDay: anchorDay,
        prorataMethod: rental.prorataMethod,
        roundingMode: rentalRoundingMode(rental.billingSnapshot),
      });
      const periodStartDb = toDatabaseDate(periodStart);
      const periodEndDb = toDatabaseDate(effectiveDate);
      const billingPeriod = await tx.billingPeriod.upsert({
        where: {
          propertyId_startDate_endDateExclusive: {
            propertyId: rental.propertyId,
            startDate: periodStartDb,
            endDateExclusive: periodEndDb,
          },
        },
        create: {
          propertyId: rental.propertyId,
          periodMonth: periodStart.getUTCMonth() + 1,
          periodYear: periodStart.getUTCFullYear(),
          startDate: periodStartDb,
          endDateExclusive: periodEndDb,
        },
        update: {},
      });
      const existing = await tx.invoice.findUnique({
        where: { rentalId_billingPeriodId: { rentalId, billingPeriodId: billingPeriod.id } },
        select: { invoiceNumber: true },
      });
      if (existing) {
        finalInvoiceNumber = existing.invoiceNumber;
      } else {
        const invoiceNumber = `INV-FINAL-${formatDateOnly(new Date()).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`;
        await tx.invoice.create({
          data: {
            rentalId,
            billingPeriodId: billingPeriod.id,
            invoiceNumber,
            invoiceType: "final",
            periodStart: periodStartDb,
            periodEndExclusive: periodEndDb,
            pricingSnapshot: {
              termination: true,
              billingAnchorDay: anchorDay,
              prorataMethod: rental.prorataMethod,
              roundingMode: rentalRoundingMode(rental.billingSnapshot),
            },
            issueDate: toDatabaseDate(todayInTimezone("Asia/Jakarta")),
            dueDate: periodEndDb,
            subtotal: calculation.amount,
            totalAmount: calculation.amount,
            paidAmount: 0,
            status: "unpaid",
            notes: `Tagihan akhir terminasi kontrak sampai ${input.effectiveDate} (tanggal akhir eksklusif).`,
            items: {
              create: [{
                itemType: "rent",
                description: `Sewa akhir prorata ${calculation.actualDays} hari`,
                quantity: calculation.actualDays,
                unitPrice: Number(rental.rentalPrice.toString()) / calculation.denominatorDays,
                totalPrice: calculation.amount,
                actualDays: calculation.actualDays,
                billableDays: calculation.actualDays,
                cycleDays: calculation.cycleDays,
                calculationSnapshot: { ...calculation, billingAnchorDay: anchorDay, finalCycle: true },
              }],
            },
          },
        });
        finalInvoiceNumber = invoiceNumber;
      }
    }

    await tx.rental.update({
      where: { id: rentalId },
      data: { status: "terminated", endDate: effectiveDate },
    });
    await tx.rentalResident.updateMany({
      where: { rentalId, status: "active" },
      data: { status: "inactive", leftAt: new Date(), isPrimary: false },
    });
    await logRental(
      tx,
      actor,
      "rental.terminated",
      rentalId,
`Mengakhiri sewa ${rental.rentalCode} efektif ${input.effectiveDate}. Alasan: ${input.reason}`,
      { effectiveDate: input.effectiveDate, reason: input.reason, finalInvoiceNumber },
    );

    return { effectiveDate: input.effectiveDate, finalInvoiceNumber };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
