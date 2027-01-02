import test from "node:test";
import assert from "node:assert/strict";
import { calculateRoomAvailability } from "../app/routes/rentals/services/rental-room-availability";

const periods = [
  { startDate: "2027-01-01", endDate: "2027-01-10", occupiedResidents: 2 },
  { startDate: "2027-01-10", endDate: "2027-01-20", occupiedResidents: 1 },
  { startDate: "2027-02-01", endDate: null, occupiedResidents: 1 },
];

test("counts active residents only when their rental overlaps the requested period", () => {
  const result = calculateRoomAvailability(periods, "2027-01-05", "2027-01-10", 3);
  assert.deepEqual(result, { occupiedResidents: 2, remainingCapacity: 1, capacity: 3, available: true });
});

test("end date is exclusive so adjacent rental periods do not overlap", () => {
  const result = calculateRoomAvailability(periods, "2027-01-10", "2027-01-20", 2);
  assert.deepEqual(result, { occupiedResidents: 1, remainingCapacity: 1, capacity: 2, available: true });
});

test("an open-ended requested rental includes future active occupancy", () => {
  const result = calculateRoomAvailability(periods, "2027-01-21", "", 1);
  assert.deepEqual(result, { occupiedResidents: 1, remainingCapacity: 0, capacity: 1, available: false });
});

test("sequential active rentals are not incorrectly added together", () => {
  const result = calculateRoomAvailability(periods, "2027-01-01", "2027-01-20", 3);
  assert.deepEqual(result, { occupiedResidents: 2, remainingCapacity: 1, capacity: 3, available: true });
});

test("overlapping occupancy that reaches capacity is reported as unavailable", () => {
  const result = calculateRoomAvailability(periods, "2027-01-05", "2027-01-08", 2);
  assert.deepEqual(result, { occupiedResidents: 2, remainingCapacity: 0, capacity: 2, available: false });
});

test("simultaneous active rentals are added at their shared dates", () => {
  const overlappingPeriods = [
    { startDate: "2027-01-01", endDate: "2027-01-15", occupiedResidents: 2 },
    { startDate: "2027-01-05", endDate: "2027-01-20", occupiedResidents: 1 },
  ];
  const result = calculateRoomAvailability(overlappingPeriods, "2027-01-01", "2027-01-20", 3);
  assert.deepEqual(result, { occupiedResidents: 3, remainingCapacity: 0, capacity: 3, available: false });
});

test("invalid dates, reversed ranges, and invalid capacities return no availability result", () => {
  assert.equal(calculateRoomAvailability(periods, "2027-02-30", "", 2), null);
  assert.equal(calculateRoomAvailability(periods, "2027-01-10", "2027-01-09", 2), null);
  assert.equal(calculateRoomAvailability(periods, "2027-01-10", "", 0), null);
});
