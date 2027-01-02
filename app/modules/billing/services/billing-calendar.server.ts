export type DateOnly = `${number}-${number}-${number}`;

const DAY_MS = 86_400_000;

export function parseDateOnly(value: string | Date): Date {
  if (value instanceof Date) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`Tanggal harus berformat YYYY-MM-DD: ${value}`);
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error(`Tanggal tidak valid: ${value}`);
  }
  return date;
}

export function formatDateOnly(date: Date): DateOnly {
  return `${date.getUTCFullYear().toString().padStart(4, "0")}-${(date.getUTCMonth() + 1)
    .toString().padStart(2, "0")}-${date.getUTCDate().toString().padStart(2, "0")}` as DateOnly;
}

export function toDatabaseDate(value: string | Date): Date {
  return parseDateOnly(value);
}

export function addDays(value: string | Date, days: number): Date {
  const date = parseDateOnly(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

export function daysBetween(start: string | Date, endExclusive: string | Date): number {
  return Math.round((parseDateOnly(endExclusive).getTime() - parseDateOnly(start).getTime()) / DAY_MS);
}

function dateAtAnchor(year: number, monthIndex: number, anchorDay: number): Date {
  if (!Number.isInteger(anchorDay) || anchorDay < 1 || anchorDay > 31) {
    throw new Error("Billing anchor harus berupa angka 1 sampai 31.");
  }
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, monthIndex, Math.min(anchorDay, lastDay)));
}

/** Returns the anchor date that is due for invoice generation on runDate, or null. */
export function scheduledBillingAnchor(
  runDate: string | Date,
  anchorDay: number,
  generationOffsetDays: number,
): Date | null {
  if (!Number.isInteger(generationOffsetDays) || generationOffsetDays < 0 || generationOffsetDays > 30) {
    throw new Error("Invoice generation offset harus berupa angka 0 sampai 30.");
  }
  const date = parseDateOnly(runDate);
  const anchor = nextAnchorAfter(addDays(date, -1), anchorDay);
  const daysUntilAnchor = Math.round((anchor.getTime() - date.getTime()) / DAY_MS);
  return daysUntilAnchor === generationOffsetDays ? anchor : null;
}

/** Returns the first anchor date strictly later than `value`. */
export function nextAnchorAfter(value: string | Date, anchorDay: number): Date {
  const date = parseDateOnly(value);
  const thisMonth = dateAtAnchor(date.getUTCFullYear(), date.getUTCMonth(), anchorDay);
  if (thisMonth.getTime() > date.getTime()) return thisMonth;
  return dateAtAnchor(date.getUTCFullYear(), date.getUTCMonth() + 1, anchorDay);
}

export function nextBillingCycle(start: string | Date, anchorDay: number) {
  const periodStart = parseDateOnly(start);
  const periodEndExclusive = nextAnchorAfter(periodStart, anchorDay);
  const followingAnchor = nextAnchorAfter(periodEndExclusive, anchorDay);
  const startAnchor = dateAtAnchor(periodStart.getUTCFullYear(), periodStart.getUTCMonth(), anchorDay);
  return {
    periodStart,
    periodEndExclusive,
    startsOnAnchor: startAnchor.getTime() === periodStart.getTime(),
    cycleDays: daysBetween(periodEndExclusive, followingAnchor),
    followingAnchor,
  };
}

export function todayInTimezone(timezone = "Asia/Jakarta"): DateOnly {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return parts as DateOnly;
}

export function dateLabelInclusive(start: string | Date, endExclusive: string | Date) {
  return {
    start: formatDateOnly(parseDateOnly(start)),
    end: formatDateOnly(addDays(endExclusive, -1)),
  };
}
