export type RoomOccupancyPeriod = {
  startDate: string;
  endDate: string | null;
  occupiedResidents: number;
};

export type RoomAvailability = {
  occupiedResidents: number;
  remainingCapacity: number;
  capacity: number;
  available: boolean;
};

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Rental end dates are exclusive. The occupied count is the peak simultaneous
 * occupancy inside the requested period, not the sum of every booking that
 * touches any part of that period. Draft rentals do not reserve capacity.
 */
export function calculateRoomAvailability(
  periods: RoomOccupancyPeriod[],
  requestedStartDate: string,
  requestedEndDate: string,
  capacity: number,
  requestedResidents = 1,
): RoomAvailability | null {
  if (!isValidDateOnly(requestedStartDate)) return null;
  if (requestedEndDate && (!isValidDateOnly(requestedEndDate) || requestedEndDate <= requestedStartDate)) return null;
  if (!Number.isInteger(capacity) || capacity < 1 || !Number.isInteger(requestedResidents) || requestedResidents < 1) return null;

  const events = new Map<string, number>();
  for (const period of periods) {
    if (!isValidDateOnly(period.startDate) ||
        (period.endDate && (!isValidDateOnly(period.endDate) || period.endDate <= period.startDate)) ||
        !Number.isFinite(period.occupiedResidents) || period.occupiedResidents <= 0) continue;

    const overlaps = period.startDate < (requestedEndDate || "9999-12-31") &&
      (!period.endDate || period.endDate > requestedStartDate);
    if (!overlaps) continue;

    const startsAt = period.startDate < requestedStartDate ? requestedStartDate : period.startDate;
    const endsAt = period.endDate && requestedEndDate && period.endDate > requestedEndDate
      ? requestedEndDate
      : period.endDate;
    events.set(startsAt, (events.get(startsAt) ?? 0) + period.occupiedResidents);
    if (endsAt) events.set(endsAt, (events.get(endsAt) ?? 0) - period.occupiedResidents);
  }

  let currentOccupancy = 0;
  let peakOccupancy = 0;
  for (const [, change] of [...events.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    currentOccupancy += change;
    peakOccupancy = Math.max(peakOccupancy, currentOccupancy);
  }

  const occupiedResidents = peakOccupancy;
  const remainingCapacity = Math.max(0, capacity - occupiedResidents);
  return {
    occupiedResidents,
    remainingCapacity,
    capacity,
    available: remainingCapacity >= requestedResidents,
  };
}
