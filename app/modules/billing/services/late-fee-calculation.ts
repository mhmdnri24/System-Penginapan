export type LateFeeType = "fixed" | "percent";

/** Returns true only after the due date plus the configured grace period. */
export function isPastDueAfterGracePeriod(input: {
  assessmentDate: Date;
  dueDate: Date;
  gracePeriodDays: number;
}): boolean {
  if (!Number.isInteger(input.gracePeriodDays) || input.gracePeriodDays < 0) {
    throw new Error("Grace period harus berupa bilangan bulat non-negatif.");
  }
  const due = new Date(Date.UTC(
    input.dueDate.getUTCFullYear(),
    input.dueDate.getUTCMonth(),
    input.dueDate.getUTCDate(),
  ));
  due.setUTCDate(due.getUTCDate() + input.gracePeriodDays);
  const assessment = Date.UTC(
    input.assessmentDate.getUTCFullYear(),
    input.assessmentDate.getUTCMonth(),
    input.assessmentDate.getUTCDate(),
  );
  return assessment > due.getTime();
}

/** Returns the fee in integer cents, with half-up rounding for percentages. */
export function calculateLateFee(input: {
  principalOutstanding: number;
  feeType: LateFeeType;
  feeValue: number;
}): number {
  if (!Number.isFinite(input.principalOutstanding) || input.principalOutstanding <= 0) return 0;
  if (!Number.isFinite(input.feeValue) || input.feeValue <= 0) return 0;
  if (input.feeType === "fixed") return Math.round(input.feeValue * 100);
  if (input.feeType === "percent") return Math.round(input.principalOutstanding * input.feeValue);
  throw new Error("Jenis denda tidak didukung.");
}
