import type { RoomStatus } from "../../../generated/prisma/client";

export interface RoomActorContext {
  organizationId: string;
  userId: string;
  ipAddress?: string;
  userAgent?: string;
}

export const ROOM_STATUS = {
  active: { label: "Aktif", tone: "mint" },
  maintenance: { label: "Perbaikan", tone: "peach" },
  inactive: { label: "Nonaktif", tone: "neutral" },
} as const;

export interface RoomRecord {
  id: string;
  code: string;
  name: string | null;
  capacity: number;
  monthlyPrice: number;
  depositAmount: number;
  status: RoomStatus;
  floorId: string;
  roomTypeId: string;
  roomTypeName: string;
  floorLabel: string;
  buildingName: string;
  propertyName: string;
}

export interface RoomFormOptions {
  floors: { id: string; label: string; propertyId: string; propertyName: string }[];
  roomTypes: { id: string; name: string; propertyId: string }[];
}

export class RoomDomainError extends Error {
  constructor(
    public readonly code: "NOT_FOUND" | "DUPLICATE_CODE" | "HAS_DEPENDENCIES" | "VALIDATION_ERROR",
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "RoomDomainError";
  }
}