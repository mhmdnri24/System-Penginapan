import type { UtilityBillingType, UtilityReadingStatus, UtilityType } from "../../../generated/prisma/client";

export interface UtilityActorContext {
  organizationId: string;
  userId: string;
  ipAddress?: string;
  userAgent?: string;
}

export class UtilityDomainError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message);
    this.name = "UtilityDomainError";
  }
}

export const UTILITY_LABELS: Record<UtilityType, string> = {
  electricity: "Listrik",
  water: "Air",
};
export const BILLING_LABELS: Record<UtilityBillingType, string> = {
  included: "Termasuk sewa",
  fixed: "Tarif tetap",
  metered: "Sesuai meter",
};
export const READING_LABELS: Record<UtilityReadingStatus, string> = {
  draft: "Draft",
  confirmed: "Dikonfirmasi",
  invoiced: "Sudah ditagihkan",
};
