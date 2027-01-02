import { randomUUID } from "node:crypto";
import type { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../../lib/db.server";
import {
  addDays,
  formatDateOnly,
  nextAnchorAfter,
  parseDateOnly,
  toDatabaseDate,
  todayInTimezone,
  scheduledBillingAnchor,
} from "./billing-calendar.server";
import type { RoundingMode } from "./billing-pricing.server";
import {
  calculateInitialRentCharge,
  calculateFinalCycleRentCharge,
  calculateRecurringRentCharge,
} from "./billing-pricing.server";
import { snapshotRentalBillingProfile } from "./billing-config.server";
import { BILLING_RUN_LEASE_DURATION_MS } from "./billing-run-lease";

function periodLabels(start: Date) {
  return { periodMonth: start.getUTCMonth() + 1, periodYear: start.getUTCFullYear() };
}

function invoiceNumber(prefix = "INV") {
  const day = formatDateOnly(new Date()).replaceAll("-", "");
  return `${prefix}-${day}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

function dueOffsetFromSnapshot(snapshot: unknown, fallback: number) {
  if (snapshot && typeof snapshot === "object" && "defaultDueOffsetDays" in snapshot) {
    const value = (snapshot as { defaultDueOffsetDays?: unknown }).defaultDueOffsetDays;
    if (typeof value === "number" && Number.isInteger(value) && value >= -15 && value <= 30) return value;
  }
  return fallback;
}

function roundingModeFromSnapshot(snapshot: unknown): RoundingMode {
  if (snapshot && typeof snapshot === "object" && "roundingMode" in snapshot) {
    const value = (snapshot as { roundingMode?: unknown }).roundingMode;
    if (value === "HALF_UP" || value === "HALF_EVEN" || value === "FLOOR" || value === "CEIL") return value;
  }
  return "HALF_UP";
}

function snapshotFromRental(rental: {
  billingAnchorDay: number;
  prorataMethod: string;
  shortStayPricingMode: string;
  minimumChargeDays: number;
  shortStayMarkupPercent: { toString(): string };
  shortStayMaxDays: number;
  billingSnapshot: unknown;
}) {
  return {
    version: 1,
    billingAnchorDay: rental.billingAnchorDay,
    prorataMethod: rental.prorataMethod,
    shortStayPricingMode: rental.shortStayPricingMode,
    minimumChargeDays: rental.minimumChargeDays,
    shortStayMarkupPercent: rental.shortStayMarkupPercent.toString(),
    shortStayMaxDays: rental.shortStayMaxDays,
    roundingMode: roundingModeFromSnapshot(rental.billingSnapshot),
    source: rental.billingSnapshot ?? "rental_defaults",
  };
}

export async function generateInitialInvoice(rentalId: string, issueDate: string | Date = todayInTimezone()) {
  await snapshotRentalBillingProfile(rentalId);

  return prisma.$transaction(async (tx) => {
    const rental = await tx.rental.findUnique({
      where: { id: rentalId },
      include: {
        property: { include: { settings: true } },
        residents: { where: { status: "active" }, include: { resident: true } },
      },
    });
    if (!rental) throw new Error("Data sewa tidak ditemukan.");
    if (rental.status !== "active") throw new Error("Invoice awal hanya dapat dibuat untuk sewa aktif.");
    if (!rental.residents.some((link) => link.isPrimary)) {
      throw new Error("Sewa harus memiliki penghuni utama sebelum invoice diterbitkan.");
    }

    const calculation = calculateInitialRentCharge({
      startDate: rental.startDate,
      periodEndExclusive: rental.endDate ?? undefined,
      monthlyRent: rental.rentalPrice.toString(),
      billingAnchorDay: rental.billingAnchorDay,
      prorataMethod: rental.prorataMethod,
      shortStayPricingMode: rental.shortStayPricingMode,
      minimumChargeDays: rental.minimumChargeDays,
      shortStayMarkupPercent: rental.shortStayMarkupPercent.toString(),
      shortStayMaxDays: rental.shortStayMaxDays,
      roundingMode: roundingModeFromSnapshot(rental.billingSnapshot),
    });

    const start = toDatabaseDate(calculation.periodStart);
    const end = toDatabaseDate(calculation.periodEndExclusive);
    const labels = periodLabels(start);
    const billingPeriod = await tx.billingPeriod.upsert({
      where: {
        propertyId_startDate_endDateExclusive: {
          propertyId: rental.propertyId,
          startDate: start,
          endDateExclusive: end,
        },
      },
      create: {
        propertyId: rental.propertyId,
        ...labels,
        startDate: start,
        endDateExclusive: end,
      },
      update: {},
    });

    const existing = await tx.invoice.findUnique({
      where: { rentalId_billingPeriodId: { rentalId, billingPeriodId: billingPeriod.id } },
      include: { items: true },
    });
    if (existing) return existing;

    const profile = rental.property.settings;
    const dueOffset = dueOffsetFromSnapshot(rental.billingSnapshot, profile?.defaultDueOffsetDays ?? 0);
    const dueDate = addDays(calculation.startsOnAnchor ? start : end, dueOffset);
    const isFinalInitialPeriod = Boolean(rental.endDate && formatDateOnly(parseDateOnly(rental.endDate)) === calculation.periodEndExclusive);
    const deposit = Number(rental.depositAmount.toString());
    const rentLines: Prisma.InvoiceItemCreateWithoutInvoiceInput[] = [
      {
        itemType: "rent" as const,
        description: `Sewa prorata ${calculation.actualDays} hari`,
        quantity: calculation.actualDays,
        unitPrice: Number(rental.rentalPrice.toString()) / calculation.denominatorDays,
        totalPrice: calculation.rentProrataAmount,
        actualDays: calculation.actualDays,
        billableDays: calculation.actualDays,
        cycleDays: calculation.cycleDays,
        calculationSnapshot: calculation as Prisma.InputJsonValue,
      },
    ];
    if (calculation.minimumStayAdjustment > 0) {
      rentLines.push({
        itemType: "minimum_stay_adjustment" as const,
        description: `Penyesuaian minimum sewa menjadi ${calculation.billableDays} hari`,
        quantity: calculation.billableDays - calculation.actualDays,
        unitPrice: Number(rental.rentalPrice.toString()) / calculation.denominatorDays,
        totalPrice: calculation.minimumStayAdjustment,
        actualDays: calculation.actualDays,
        billableDays: calculation.billableDays,
        cycleDays: calculation.cycleDays,
        calculationSnapshot: calculation as Prisma.InputJsonValue,
      });
    }
    if (calculation.shortStayPremium > 0) {
      rentLines.push({
        itemType: "short_stay_premium" as const,
        description: `Premium short-stay ${calculation.appliedMarkupPercent}%`,
        quantity: 1,
        unitPrice: calculation.shortStayPremium,
        totalPrice: calculation.shortStayPremium,
        actualDays: calculation.actualDays,
        billableDays: calculation.billableDays,
        cycleDays: calculation.cycleDays,
        markupPercent: calculation.appliedMarkupPercent,
        calculationSnapshot: calculation as Prisma.InputJsonValue,
      });
    }
    if (deposit > 0) {
      rentLines.push({
        itemType: "deposit" as const,
        description: "Deposit / uang jaminan (dapat dikembalikan sesuai kontrak)",
        quantity: 1,
        unitPrice: deposit,
        totalPrice: deposit,
        actualDays: null,
        billableDays: null,
        cycleDays: null,
        calculationSnapshot: { refundableDeposit: true },
      });
    }

    const total = calculation.totalRentCharge + deposit;
    return tx.invoice.create({
      data: {
        rentalId,
        billingPeriodId: billingPeriod.id,
        invoiceNumber: invoiceNumber("INV-INIT"),
        invoiceType: isFinalInitialPeriod ? "final" : "initial",
        periodStart: start,
        periodEndExclusive: end,
        pricingSnapshot: snapshotFromRental(rental) as Prisma.InputJsonValue,
        issueDate: toDatabaseDate(issueDate),
        dueDate: toDatabaseDate(dueDate),
        subtotal: total,
        totalAmount: total,
        paidAmount: 0,
        status: "unpaid",
        notes: isFinalInitialPeriod
          ? "Invoice awal sekaligus tagihan akhir kontrak; dihitung sampai tanggal akhir sewa (eksklusif)."
          : "Invoice awal dibuat oleh Billing Engine.",
        items: { create: rentLines },
      },
      include: { items: true },
    });
  });
}

export async function generateRecurringInvoice(rentalId: string, billingDate: string | Date, issueDate: string | Date = billingDate) {
  await snapshotRentalBillingProfile(rentalId);

  return prisma.$transaction(async (tx) => {
    const rental = await tx.rental.findUnique({
      where: { id: rentalId },
      include: { property: { include: { settings: true } } },
    });
    if (!rental) throw new Error("Data sewa tidak ditemukan.");
    if (rental.status !== "active") throw new Error("Sewa tidak aktif.");

    const start = parseDateOnly(billingDate);
    const expectedAnchor = nextAnchorAfter(addDays(start, -1), rental.billingAnchorDay);
    if (formatDateOnly(expectedAnchor) !== formatDateOnly(start)) {
      throw new Error(`Tanggal billing ${formatDateOnly(start)} bukan tanggal anchor ${rental.billingAnchorDay}.`);
    }
    if (parseDateOnly(rental.startDate).getTime() > start.getTime()) {
      throw new Error("Tanggal billing mendahului tanggal mulai sewa.");
    }
    if (rental.endDate && parseDateOnly(rental.endDate).getTime() <= start.getTime()) {
      throw new Error("Sewa sudah berakhir sebelum periode billing dimulai.");
    }

    const fullCycleEnd = nextAnchorAfter(start, rental.billingAnchorDay);
    const isFinalPartialCycle = Boolean(rental.endDate && parseDateOnly(rental.endDate).getTime() < fullCycleEnd.getTime());
    const end = isFinalPartialCycle ? parseDateOnly(rental.endDate!) : fullCycleEnd;
    const labels = periodLabels(start);
    const billingPeriod = await tx.billingPeriod.upsert({
      where: {
        propertyId_startDate_endDateExclusive: {
          propertyId: rental.propertyId,
          startDate: start,
          endDateExclusive: end,
        },
      },
      create: {
        propertyId: rental.propertyId,
        ...labels,
        startDate: start,
        endDateExclusive: end,
      },
      update: {},
    });

    const existing = await tx.invoice.findUnique({
      where: { rentalId_billingPeriodId: { rentalId, billingPeriodId: billingPeriod.id } },
      include: { items: true },
    });
    if (existing) return existing;

    const finalCalculation = isFinalPartialCycle
      ? calculateFinalCycleRentCharge({
          monthlyRent: rental.rentalPrice.toString(),
          periodStart: start,
          periodEndExclusive: end,
          billingAnchorDay: rental.billingAnchorDay,
          prorataMethod: rental.prorataMethod,
          roundingMode: roundingModeFromSnapshot(rental.billingSnapshot),
        })
      : null;
    const monthlyRent = finalCalculation?.amount ?? calculateRecurringRentCharge(rental.rentalPrice.toString(), roundingModeFromSnapshot(rental.billingSnapshot));
    const dueOffset = dueOffsetFromSnapshot(rental.billingSnapshot, rental.property.settings?.defaultDueOffsetDays ?? 0);
    return tx.invoice.create({
      data: {
        rentalId,
        billingPeriodId: billingPeriod.id,
        invoiceNumber: invoiceNumber("INV-RENT"),
        invoiceType: isFinalPartialCycle ? "final" : "recurring",
        periodStart: start,
        periodEndExclusive: end,
        pricingSnapshot: snapshotFromRental(rental) as Prisma.InputJsonValue,
        issueDate: toDatabaseDate(issueDate),
        dueDate: toDatabaseDate(addDays(start, dueOffset)),
        subtotal: monthlyRent,
        totalAmount: monthlyRent,
        paidAmount: 0,
        status: "unpaid",
        notes: isFinalPartialCycle
          ? "Tagihan akhir prorata sampai tanggal akhir sewa (eksklusif)."
          : "Invoice sewa bulanan dibuat oleh Billing Engine.",
        items: {
          create: [{
            itemType: "rent",
            description: isFinalPartialCycle ? `Sewa akhir prorata ${finalCalculation!.actualDays} hari` : "Sewa kamar bulanan",
            quantity: finalCalculation?.actualDays ?? 1,
            unitPrice: finalCalculation
              ? Number(rental.rentalPrice.toString()) / finalCalculation.denominatorDays
              : monthlyRent,
            totalPrice: monthlyRent,
            actualDays: finalCalculation?.actualDays,
            billableDays: finalCalculation?.actualDays,
            cycleDays: finalCalculation?.cycleDays,
            calculationSnapshot: finalCalculation
              ? { ...finalCalculation, billingAnchorDay: rental.billingAnchorDay, finalCycle: true }
              : { monthlyRent, billingAnchorDay: rental.billingAnchorDay },
          }],
        },
      },
      include: { items: true },
    });
  });
}

class BillingRunLeaseLostError extends Error {
  constructor() {
    super("BillingRun lease sudah tidak dimiliki worker ini; proses dihentikan.");
    this.name = "BillingRunLeaseLostError";
  }
}

export async function runPropertyBilling(propertyId: string, billingDate: string | Date, issueDate: string | Date = billingDate) {
  const date = parseDateOnly(billingDate);
  const dateKey = formatDateOnly(date);
  const settings = await prisma.propertySetting.findUnique({ where: { propertyId } });
  const anchorDay = settings?.billingAnchorDay ?? 28;
  const anchorForDate = nextAnchorAfter(addDays(date, -1), anchorDay);
  if (formatDateOnly(anchorForDate) !== dateKey) {
    throw new Error(`${dateKey} bukan tanggal anchor billing properti.`);
  }

  const property = await prisma.property.findUnique({ where: { id: propertyId } });
  if (!property) throw new Error("Properti tidak ditemukan.");

  const idempotencyKey = `billing:${propertyId}:${dateKey}`;
  const run = await prisma.billingRun.upsert({
    where: { idempotencyKey },
    create: {
      organizationId: property.organizationId,
      propertyId,
      runNumber: `BR-${dateKey.replaceAll("-", "")}-${randomUUID().slice(0, 6).toUpperCase()}`,
      billingDate: date,
      idempotencyKey,
      status: "failed",
    },
    update: {},
  });
  if (run.status === "completed") return run;

  const now = new Date();
  const leaseToken = randomUUID();
  const leaseOwner = `${process.env.HOSTNAME ?? "billing-worker"}:${process.pid}`;
  const leaseExpiresAt = new Date(now.getTime() + BILLING_RUN_LEASE_DURATION_MS);

  // updateMany is a single conditional UPDATE in PostgreSQL. Concurrent workers
  // race on the same row; only one can change it while the lease is valid.
  const claim = await prisma.billingRun.updateMany({
    where: {
      id: run.id,
      status: { not: "completed" },
      OR: [
        { status: { not: "running" } },
        { leaseExpiresAt: null },
        { leaseExpiresAt: { lte: now } },
      ],
    },
    data: {
      status: "running",
      leaseOwner,
      leaseToken,
      leaseExpiresAt,
      heartbeatAt: now,
      startedAt: now,
      completedAt: null,
    },
  });

  if (claim.count === 0) {
    const current = await prisma.billingRun.findUnique({ where: { id: run.id } });
    if (!current) throw new Error("BillingRun tidak ditemukan setelah claim.");
    return current;
  }

  const heartbeat = async () => {
    const heartbeatAt = new Date();
    const renewed = await prisma.billingRun.updateMany({
      where: {
        id: run.id,
        status: "running",
        leaseToken,
        leaseExpiresAt: { gt: heartbeatAt },
      },
      data: {
        heartbeatAt,
        leaseExpiresAt: new Date(heartbeatAt.getTime() + BILLING_RUN_LEASE_DURATION_MS),
      },
    });
    if (renewed.count !== 1) throw new BillingRunLeaseLostError();
  };


  let heartbeatError: unknown = null;
  let heartbeatInFlight = false;
  const heartbeatTimer = setInterval(() => {
    if (heartbeatInFlight || heartbeatError) return;
    heartbeatInFlight = true;
    void heartbeat()
      .catch((error) => {
        heartbeatError = error;
      })
      .finally(() => {
        heartbeatInFlight = false;
      });
  }, Math.floor(BILLING_RUN_LEASE_DURATION_MS / 3));

  try {
    const rentals = await prisma.rental.findMany({
      where: {
        propertyId,
        status: "active",
        startDate: { lte: date },
        OR: [{ endDate: null }, { endDate: { gt: date } }],
      },
      select: { id: true },
    });
  
    let generatedCount = 0;
    let skippedCount = 0;
    const errors: Array<{ rentalId: string; message: string }> = [];
    for (const rental of rentals) {
      // A heartbeat failure is fatal; do not continue without a valid lease.
      if (heartbeatError) throw heartbeatError;
      await heartbeat();
      try {
        const invoice = await generateRecurringInvoice(rental.id, date, issueDate);
        if (invoice.invoiceType === "recurring" || invoice.invoiceType === "final") generatedCount += 1;
        else skippedCount += 1;
      } catch (error) {
        if (error instanceof BillingRunLeaseLostError) throw error;
        errors.push({ rentalId: rental.id, message: error instanceof Error ? error.message : "Unknown error" });
      }
    }
  
    if (heartbeatError) throw heartbeatError;
    if (heartbeatInFlight) {
      while (heartbeatInFlight) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    }
    if (heartbeatError) throw heartbeatError;

    const completedAt = new Date();
    const finished = await prisma.billingRun.updateMany({
      where: {
        id: run.id,
        status: "running",
        leaseToken,
        leaseExpiresAt: { gt: completedAt },
      },
      data: {
        totalRentals: rentals.length,
        generatedCount,
        skippedCount,
        failedCount: errors.length,
        errorSummary: errors.length ? errors : undefined,
        status: errors.length ? (generatedCount ? "completed_with_errors" : "failed") : "completed",
        completedAt,
        leaseOwner: null,
        leaseToken: null,
        leaseExpiresAt: null,
        heartbeatAt: completedAt,
      },
    });
    if (finished.count !== 1) throw new BillingRunLeaseLostError();
  
    const completed = await prisma.billingRun.findUnique({ where: { id: run.id } });
    if (!completed) throw new Error("BillingRun tidak ditemukan setelah proses selesai.");
    return completed;
  }
  } finally {
    clearInterval(heartbeatTimer);
  }


/** Run the scheduled job H-N days before the next billing anchor. */
export async function runScheduledBilling(propertyId: string, runDate: string | Date) {
  const date = parseDateOnly(runDate);
  const settings = await prisma.propertySetting.findUnique({ where: { propertyId } });
  const anchorDay = settings?.billingAnchorDay ?? 28;
  const generationOffset = settings?.invoiceGenerationOffsetDays ?? 3;
  const anchorOnGenerationDate = scheduledBillingAnchor(date, anchorDay, generationOffset);
  if (!anchorOnGenerationDate) {
    throw new Error(`Billing job dijadwalkan H-${generationOffset}; ${formatDateOnly(date)} bukan tanggal generate invoice untuk anchor ${anchorDay}.`);
  }
  return runPropertyBilling(propertyId, anchorOnGenerationDate, date);
}
