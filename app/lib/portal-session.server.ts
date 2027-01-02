import { createCookieSessionStorage, redirect } from "react-router";
import { prisma } from "./db.server";

const secret = process.env.SESSION_SECRET;
if (process.env.NODE_ENV === "production" && !secret) {
  throw new Error("SESSION_SECRET wajib diatur pada environment production.");
}

const storage = createCookieSessionStorage({
  cookie: {
    name: "__kost_resident_session",
    httpOnly: true,
    path: "/portal",
    sameSite: "lax",
    secrets: [secret || "development-only-change-this-secret"],
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 14,
  },
});

export const getResidentPortalSession = storage.getSession;
export const commitResidentPortalSession = storage.commitSession;
export const destroyResidentPortalSession = storage.destroySession;

export async function requireResidentPortalSession(request: Request) {
  const session = await storage.getSession(request.headers.get("Cookie"));
  const residentId = session.get("residentId");
  const organizationId = session.get("organizationId");
  if (typeof residentId !== "string" || typeof organizationId !== "string") {
    const url = new URL(request.url);
    const returnTo = `${url.pathname}${url.search}`;
    throw redirect(`/portal/login?returnTo=${encodeURIComponent(returnTo)}`);
  }

  const resident = await prisma.resident.findFirst({
    where: {
      id: residentId,
      organizationId,
      status: "active",
      user: { isActive: true },
      organization: { status: "active" },
    },
    select: { id: true, organizationId: true, fullName: true, residentCode: true },
  });
  if (!resident) {
    const response = redirect("/portal/login?reason=session-expired");
    response.headers.append("Set-Cookie", await storage.destroySession(session));
    throw response;
  }
  return { session, resident };
}
