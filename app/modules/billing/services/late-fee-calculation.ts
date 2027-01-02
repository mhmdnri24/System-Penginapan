export type LateFeeType = "fixed" | "percent";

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
