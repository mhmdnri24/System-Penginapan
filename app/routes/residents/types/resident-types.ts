import type { ResidentStatus } from "../../../generated/prisma/client";

export interface ResidentActorContext {
  organizationId: string;
  userId: string;
  ipAddress?: string;
  userAgent?: string;
}

export const RESIDENT_STATUS = {
  active: { label: "Aktif", tone: "mint" },
  inactive: { label: "Nonaktif", tone: "neutral" },
} as const;

export interface ResidentRecord {
  id: string;
  residentCode: string;
  fullName: string;
  nik: string | null;
  phone: string | null;
  email: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  status: ResidentStatus;
  currentRoom: string | null;
}

export class ResidentDomainError extends Error {
  constructor(
    public readonly code: "NOT_FOUND" | "DUPLICATE" | "HAS_DEPENDENCIES",
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ResidentDomainError";
  }
}