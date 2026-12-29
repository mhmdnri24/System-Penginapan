export interface UserActorContext {
  organizationId: string;
  userId: string;
  memberId: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface UserRoleOption {
  id: string;
  code: string;
  name: string;
}

export interface UserRecord {
  id: string;
  isActive: boolean;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    isActive: boolean;
  };
  roles: UserRoleOption[];
}

export interface UserFormOptions {
  roles: UserRoleOption[];
}

export class UserDomainError extends Error {
  constructor(
    public readonly code: "NOT_FOUND" | "DUPLICATE" | "INVALID_ROLE" | "PROTECTED" | "VALIDATION_ERROR",
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "UserDomainError";
  }
}
