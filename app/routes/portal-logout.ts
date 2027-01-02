import { redirect } from "react-router";
import type { Route } from "./+types/portal-logout";
import { destroyResidentPortalSession, getResidentPortalSession } from "../lib/portal-session.server";

export async function action({ request }: Route.ActionArgs) {
  const session = await getResidentPortalSession(request.headers.get("Cookie"));
  return redirect("/portal/login", { headers: { "Set-Cookie": await destroyResidentPortalSession(session) } });
}
