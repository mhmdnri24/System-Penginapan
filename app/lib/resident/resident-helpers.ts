import { data } from "react-router";
import { z } from "zod";
import { ResidentDomainError } from "../../routes/residents/types/resident-types";

export const residentActor = (
  request: Request,
  auth: { organization: { id: string }; user: { id: string } },
) => ({
  organizationId: auth.organization.id,
  userId: auth.user.id,
  ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
  userAgent: request.headers.get("user-agent") ?? undefined,
});

export const extractResidentFormData = (formData: FormData) => Object.fromEntries(formData);

export function residentErrorResponse(err: unknown) {
  if (err instanceof ResidentDomainError) {
    return data({ ok: false, message: err.message }, { status: err.status });
  }
  if (err instanceof z.ZodError) {
    return data({ ok: false, message: err.issues[0].message }, { status: 400 });
  }
  console.error(err);
  return data({ ok: false, message: "Operasi penghuni gagal diproses." }, { status: 500 });
}