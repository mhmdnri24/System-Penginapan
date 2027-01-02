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
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Rental end dates are exclusive. Draft rentals do not reserve capacity;
 * only active rental periods are supplied to this calculation.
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

  const occupiedResidents = periods.reduce((total, period) => {
    const overlaps = period.startDate < (requestedEndDate || "9999-12-31") &&
      (!period.endDate || period.endDate > requestedStartDate);
    return total + (overlaps ? Math.max(0, period.occupiedResidents) : 0);
  }, 0);
  const remainingCapacity = Math.max(0, capacity - occupiedResidents);
  return {
    occupiedResidents,
    remainingCapacity,
    capacity,
    available: remainingCapacity >= requestedResidents,
  };
}
