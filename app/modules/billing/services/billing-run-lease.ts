export const BILLING_RUN_LEASE_DURATION_MS = 5 * 60 * 1000;

export type BillingRunLeaseSnapshot = {
  status: string;
  leaseExpiresAt: Date | null;
};

/** Mirrors the atomic database claim predicate for deterministic policy tests. */
export function isBillingRunLeaseClaimable(run: BillingRunLeaseSnapshot, now: Date): boolean {
  if (run.status === "completed") return false;
  if (run.status !== "running") return true;
  return run.leaseExpiresAt === null || run.leaseExpiresAt.getTime() <= now.getTime();
}
