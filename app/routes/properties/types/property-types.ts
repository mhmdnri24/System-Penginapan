 import type { Prisma, RecordStatus } from "../../../generated/prisma/client";

 

export interface PropertyActorContext {
  organizationId: string;
  userId: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface PropertyStatistics {
  totalProperties: number;
  activeProperties: number;
  inactiveProperties: number;
  totalBuildings: number;
  totalRooms: number;
  activeRooms: number;
}

export interface PropertyListItem {
  id: string;
  code: string;
  name: string;
  address: string | null;
  city: string | null;
  province: string | null;
  postalCode: string | null;
  status: RecordStatus;
  createdAt: Date;
  updatedAt: Date;
  buildingCount: number;
  roomTypeCount: number;
  rentalCount: number;
}

export interface PropertyListResult {
  items: PropertyListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statistics: PropertyStatistics;
}

export type PropertyDetailRecord = Prisma.PropertyGetPayload<{
  include: {
    settings: true;
    _count: {
      select: {
        buildings: true;
        roomTypes: true;
        rentals: true;
        billingPeriods: true;
        automationRules: true;
        billingRuns: true;
      };
    };
  };
}>;

export class PropertyDomainError extends Error {
  constructor(
    public readonly code:
      | "NOT_FOUND"
      | "DUPLICATE_CODE"
      | "HAS_DEPENDENCIES"
      | "VALIDATION_ERROR",
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "PropertyDomainError";
  }
}