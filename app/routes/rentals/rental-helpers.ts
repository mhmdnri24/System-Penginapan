import { data } from "react-router";
import { z } from "zod";
import type { RentalActor } from "./services/rental-service.server";

export function rentalActor(request: Request, auth: { organization: { id: string }; user: { id: string } }): RentalActor {
  return {
    organizationId: auth.organization.id,
    userId: auth.user.id,
    ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
    userAgent: request.headers.get("user-agent") ?? undefined,
  };
}

export function rentalErrorResponse(error: unknown) {
  if (error instanceof Response) throw error;
  if (error instanceof z.ZodError) return data({ ok: false, message: error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  console.error(error);
  return data({ ok: false, message: error instanceof Error ? error.message : "Operasi sewa gagal diproses." }, { status: 400 });
}
