import { data, Form, redirect, useActionData, useNavigation } from "react-router";
import type { Route } from "./+types/portal-login";
import { prisma } from "../lib/db.server";
import { verifyPassword } from "../lib/password.server";
import { commitResidentPortalSession, destroyResidentPortalSession, getResidentPortalSession } from "../lib/portal-session.server";

function safeReturnTo(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !value.startsWith("/portal") || value.startsWith("//") || value === "/portal/login" || value === "/portal/logout") return "/portal";
  return value;
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = await getResidentPortalSession(request.headers.get("Cookie"));
  const residentId = session.get("residentId");
  const organizationId = session.get("organizationId");
  if (typeof residentId === "string" && typeof organizationId === "string") {
    const active = await prisma.resident.findFirst({
      where: { id: residentId, organizationId, status: "active", user: { isActive: true }, organization: { status: "active" } },
      select: { id: true },
    });
    if (active) throw redirect("/portal");
    const url = new URL(request.url);
    return data({ returnTo: url.searchParams.get("returnTo") ?? "/portal" }, {
      headers: { "Set-Cookie": await destroyResidentPortalSession(session) },
    });
  }
  const url = new URL(request.url);
  return { returnTo: url.searchParams.get("returnTo") ?? "/portal" };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password || email.length > 254 || password.length > 200) {
    return { error: "Email atau password tidak valid." };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    include: { resident: { select: { id: true, organizationId: true, status: true, organization: { select: { status: true } } } }, memberships: { select: { id: true } } },
  });
  if (!user || !user.isActive || user.memberships.length > 0 || !user.resident || user.resident.status !== "active" || user.resident.organization.status !== "active" ||
      !(await verifyPassword(password, user.password))) {
    return { error: "Email atau password salah, atau akun portal belum aktif." };
  }

  const session = await getResidentPortalSession(request.headers.get("Cookie"));
  session.set("residentId", user.resident.id);
  session.set("organizationId", user.resident.organizationId);
  return redirect(safeReturnTo(form.get("returnTo")), {
    headers: { "Set-Cookie": await commitResidentPortalSession(session) },
  });
}

export default function ResidentPortalLogin({ loaderData }: Route.ComponentProps) {
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const returnTo = loaderData.returnTo;
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto flex min-h-[85vh] max-w-md flex-col justify-center">
        <div className="mb-7 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-700 text-2xl font-bold text-white">P</div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Portal Penghuni</h1>
          <p className="mt-1 text-sm text-slate-500">Masuk untuk melihat tagihan dan melakukan pembayaran.</p>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          {result?.error && <div role="alert" className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{result.error}</div>}
          <Form method="post" reloadDocument className="space-y-4">
            <input type="hidden" name="returnTo" value={returnTo}/>
            <label className="block text-sm font-medium text-slate-700">Email
              <input name="email" type="email" autoComplete="username" required className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-4 outline-none focus:border-emerald-600" placeholder="nama@email.com"/>
            </label>
            <label className="block text-sm font-medium text-slate-700">Password
              <input name="password" type="password" autoComplete="current-password" required className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-4 outline-none focus:border-emerald-600" placeholder="Password portal"/>
            </label>
            <button disabled={busy} className="h-12 w-full rounded-xl bg-emerald-700 font-semibold text-white disabled:opacity-60">{busy ? "Memeriksa..." : "Masuk ke Portal"}</button>
          </Form>
        </div>
        <p className="mt-5 text-center text-xs leading-5 text-slate-500">Belum memiliki akses portal? Hubungi admin penginapan untuk mengaktifkan akun penghuni.</p>
      </div>
    </main>
  );
}
