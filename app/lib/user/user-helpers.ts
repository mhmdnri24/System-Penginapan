import { data } from "react-router";
import { z } from "zod";
import { UserDomainError, type UserActorContext } from "../../routes/users/types/user-types";

export const userActor = (
  request: Request,
  auth: { organization: { id: string }; user: { id: string }; memberId: string },
): UserActorContext => ({
  organizationId: auth.organization.id,
  userId: auth.user.id,
  memberId: auth.memberId,
  ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
  userAgent: request.headers.get("user-agent") ?? undefined,
});

export const extractUserFormData = (formData: FormData) =>
  Object.fromEntries(formData.entries());

export function userErrorResponse(err: unknown) {
  if (err instanceof UserDomainError) {
    return data({ ok: false, message: err.message }, { status: err.status });
  }
  if (err instanceof z.ZodError) {
    return data({ ok: false, message: err.issues[0]?.message ?? "Data pengguna tidak valid." }, { status: 400 });
  }
  console.error(err);
  return data({ ok: false, message: "Operasi pengguna gagal diproses." }, { status: 500 });
}
