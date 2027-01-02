import { Form, Link, redirect, useActionData, useNavigation } from "react-router";
import type { Route } from "./+types/resident-portal-access";
import { PageHeader } from "../components/page-header";
import { Alert, Button, Card, Field, Input } from "../components/ui";
import { requirePermission } from "../lib/auth.server";
import { hashPassword } from "../lib/password.server";
import { prisma } from "../lib/db.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  const auth = await requirePermission(request, "users.manage");
  const resident = await prisma.resident.findFirst({
    where: { id: params.residentId, organizationId: auth.organization.id },
    include: { user: { select: { id: true, email: true, isActive: true } } },
  });
  if (!resident) throw new Response("Penghuni tidak ditemukan.", { status: 404 });
  return {
    resident: {
      id: resident.id, name: resident.fullName, email: resident.email,
      linked: Boolean(resident.userId), accountEmail: resident.user?.email ?? null,
      accountActive: resident.user?.isActive ?? false,
    },
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const auth = await requirePermission(request, "users.manage");
  const form = await request.formData();
  const password = String(form.get("password") ?? "");
  const confirmation = String(form.get("confirmation") ?? "");
  if (password.length < 12 || password.length > 200) {
    return { error: "Password harus terdiri dari 12–200 karakter." };
  }
  if (password !== confirmation) return { error: "Konfirmasi password tidak sama." };

  const resident = await prisma.resident.findFirst({
    where: { id: params.residentId, organizationId: auth.organization.id },
    include: { user: { select: { id: true } } },
  });
  if (!resident) throw new Response("Penghuni tidak ditemukan.", { status: 404 });
  if (!resident.email) return { error: "Email penghuni wajib diisi sebelum akses portal dibuat." };
  if (resident.userId) {
    const linkedAccount = await prisma.user.findUnique({ where: { id: resident.userId }, include: { _count: { select: { memberships: true } } } });
    if (linkedAccount && linkedAccount._count.memberships > 0) {
      return { error: "Akun ini juga memiliki akses staf/admin. Gunakan email terpisah untuk akun portal penghuni." };
    }
  }

  const email = resident.email.trim().toLowerCase();
  const passwordHash = await hashPassword(password);
  try {
    await prisma.$transaction(async (tx) => {
      if (resident.userId && resident.user) {
        await tx.user.update({ where: { id: resident.userId }, data: { password: passwordHash, isActive: true } });
      } else {
        const existing = await tx.user.findUnique({ where: { email }, select: { id: true } });
        if (existing) throw new Error("Email sudah digunakan akun lain. Hubungi administrator untuk meninjau relasi akun.");
        const user = await tx.user.create({
          data: { name: resident.fullName, email, password: passwordHash },
          select: { id: true },
        });
        await tx.resident.update({ where: { id: resident.id }, data: { userId: user.id } });
      }
      await tx.activityLog.create({
        data: {
          organizationId: auth.organization.id, userId: auth.user.id,
          action: "resident.portal_access_configured", entityType: "Resident", entityId: resident.id,
          description: `Mengaktifkan atau mengatur ulang akses portal penghuni ${resident.residentCode}.`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
          userAgent: request.headers.get("user-agent"),
        },
      });
    });
    return redirect(`/penghuni/${resident.id}`);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Akses portal gagal disiapkan." };
  }
}

export default function ResidentPortalAccess({ loaderData }: Route.ComponentProps) {
  const { resident } = loaderData;
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  return (
    <div className="space-y-5">
      <PageHeader title="Akses Portal Penghuni" description={resident.name} actions={<Link to={`/penghuni/${resident.id}`} className="soft rounded-full px-4 py-2 text-sm font-semibold">Kembali</Link>} />
      {result?.error && <Alert tone="danger" title={result.error} />}
      <Card className="max-w-xl space-y-4">
        <div>
          <p className="text-sm text-stone-500">Status akun</p>
          <p className="mt-1 font-semibold">{resident.linked ? (resident.accountActive ? "Akun portal aktif" : "Akun portal nonaktif") : "Belum memiliki akun portal"}</p>
          <p className="mt-1 text-sm text-stone-500">Email login: {resident.accountEmail ?? resident.email ?? "Belum tersedia"}</p>
        </div>
        <p className="text-sm text-stone-600">Atur password awal atau reset password penghuni. Sampaikan password sementara kepada penghuni melalui saluran komunikasi yang aman.</p>
        <Form method="post" className="space-y-4">
          <Field label="Password portal" hint="Minimal 12 karakter. Jangan gunakan password admin.">
            <Input name="password" type="password" minLength={12} maxLength={200} autoComplete="new-password" required />
          </Field>
          <Field label="Ulangi password">
            <Input name="confirmation" type="password" minLength={12} maxLength={200} autoComplete="new-password" required />
          </Field>
          <Button type="submit" loading={busy}>{resident.linked ? "Simpan Password Baru" : "Aktifkan Akun Portal"}</Button>
        </Form>
      </Card>
    </div>
  );
}
