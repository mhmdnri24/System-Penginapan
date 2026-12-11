import { createCookieSessionStorage, redirect } from "react-router";

const sessionSecret = process.env.SESSION_SECRET;
if (process.env.NODE_ENV === "production" && !sessionSecret) {
  throw new Error("SESSION_SECRET wajib diatur pada environment production.");
}

const storage = createCookieSessionStorage({
  cookie: {
    name: "__kost_session",
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secrets: [sessionSecret || "development-only-change-this-secret"],
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
  },
});

export const getSession = storage.getSession;
export const commitSession = storage.commitSession;
export const destroySession = storage.destroySession;

export async function requireSession(request: Request) {
  const session = await getSession(request.headers.get("Cookie"));
  const userId = session.get("userId");
  const organizationId = session.get("organizationId");

  if (typeof userId !== "string" || typeof organizationId !== "string") {
    const url = new URL(request.url);
    const returnTo = `${url.pathname}${url.search}`;
    throw redirect(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  }

  return { session, userId, organizationId };
}
