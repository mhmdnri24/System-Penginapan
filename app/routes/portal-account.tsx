import { Form, redirect, useActionData, useNavigation } from "react-router";
import type { Route } from "./+types/portal-account";
import { requireResidentPortalSession } from "../lib/portal-session.server";
import { prisma } from "../lib/db.server";
import { hashPassword, verifyPassword } from "../lib/password.server";

export async function loader({ request }: Route.LoaderArgs) {
  const { resident } = await requireResidentPortalSession(request);
  return { residentName: resident.fullName };
}

export async function action({ request }: Route.ActionArgs) {
  const { resident } = await requireResidentPortalSession(request);
  const form = await request.formData();
  const currentPassword = String(form.get("currentPassword") ?? "");
  const newPassword = String(form.get("newPassword") ?? "");
  const confirmation = String(form.get("confirmation") ?? "");
  if (newPassword.length < 12 || newPassword.length > 200) return { error: "Password baru harus terdiri dari 12–200 karakter." };
  if (newPassword !== confirmation) return { error: "Konfirmasi password tidak sama." };

  const user = await prisma.user.findFirst({
    where: { resident: { id: resident.id }, isActive: true },
    select: { id: true, password: true },
  });
  if (!user || !(await verifyPassword(currentPassword, user.password))) {
    return { error: "Password saat ini tidak benar." };
  }
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { password: passwordHash } });
    await tx.activityLog.create({
      data: {
        organizationId: resident.organizationId, userId: user.id,
        action: "resident.portal_password_changed", entityType: "Resident", entityId: resident.id,
        description: `Penghuni ${resident.residentCode} mengubah password portal.`,
        ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        userAgent: request.headers.get("user-agent"),
      },
    });
  });
  return redirect("/portal");
}

export default function ResidentPortalAccount({ loaderData }: Route.ComponentProps) {
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-lg space-y-5">
        <a href="/portal" className="inline-flex min-h-10 items-center text-sm font-semibold text-emerald-800">← Kembali ke portal</a>
        <div><p className="text-xs font-semibold tracking-wider text-emerald-700">PENGATURAN AKUN</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Ganti Password</h1><p className="mt-1 text-sm text-slate-500">{loaderData.residentName}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          {result?.error && <div role="alert" className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{result.error}</div>}
          <Form method="post" className="space-y-4">
            <label className="block text-sm font-medium text-slate-700">Password saat ini<input name="currentPassword" type="password" autoComplete="current-password" required className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-4"/></label>
            <label className="block text-sm font-medium text-slate-700">Password baru<input name="newPassword" type="password" minLength={12} maxLength={200} autoComplete="new-password" required className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-4"/></label>
            <label className="block text-sm font-medium text-slate-700">Ulangi password baru<input name="confirmation" type="password" minLength={12} maxLength={200} autoComplete="new-password" required className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-4"/></label>
            <button disabled={busy} className="h-12 w-full rounded-xl bg-emerald-700 font-semibold text-white disabled:opacity-60">{busy ? "Menyimpan..." : "Simpan Password"}</button>
          </Form>
        </div>
      </div>
    </main>
  );
}
