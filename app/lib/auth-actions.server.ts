import { redirect } from "react-router";
 
import { prisma } from "./db.server";
import { Prisma } from "../generated/prisma/client";
import { loginSchema, registerSchema } from "./auth-schema";
import { commitSession, destroySession, getSession } from "./session.server";
import { hashPassword, verifyPassword } from "./password.server";

const DEFAULT_PERMISSIONS = [
  ["dashboard.view", "dashboard", "Lihat Dashboard"],
  ["properties.view", "properties", "Lihat Properti"],
  ["properties.create", "properties", "Tambah Properti"],
  ["properties.update", "properties", "Ubah Properti"],
  ["properties.delete", "properties", "Hapus Properti"],
  ["rooms.view", "rooms", "Lihat Kamar"],
  ["rooms.create", "rooms", "Tambah Kamar"],
  ["rooms.update", "rooms", "Ubah Kamar"],
  ["rooms.delete", "rooms", "Hapus Kamar"],
  ["residents.view", "residents", "Lihat Penghuni"],
  ["residents.create", "residents", "Tambah Penghuni"],
  ["residents.update", "residents", "Ubah Penghuni"],
  ["residents.delete", "residents", "Hapus Penghuni"],
  ["rentals.view", "rentals", "Lihat Sewa"],
  ["rentals.create", "rentals", "Tambah Sewa"],
  ["rentals.update", "rentals", "Ubah Sewa"],
  ["rentals.terminate", "rentals", "Akhiri Sewa"],
  ["invoices.view", "invoices", "Lihat Tagihan"],
  ["invoices.create", "invoices", "Buat Tagihan"],
  ["payments.view", "payments", "Lihat Pembayaran"],
  ["payments.verify", "payments", "Verifikasi Pembayaran"],
  ["smart_lock.view", "smart_lock", "Lihat Smart Lock"],
  ["smart_lock.manage", "smart_lock", "Kelola Smart Lock"],
  ["users.view", "users", "Lihat Pengguna"],
  ["users.manage", "users", "Kelola Pengguna"],
  ["roles.view", "roles", "Lihat Role"],
  ["roles.manage", "roles", "Kelola Role & Permission"],
  ["settings.manage", "settings", "Kelola Pengaturan"],
] as const;

function safeReturnTo(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

export async function loginAction(request: Request) {
  const formData = await request.formData();
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten().fieldErrors, values: { email: String(formData.get("email") ?? "") } };
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    include: {
      memberships: {
        where: { isActive: true, organization: { status: "active" } },
        orderBy: { createdAt: "asc" },
        select: { organizationId: true },
      },
    },
  });

  if (!user || !user.isActive || !(await verifyPassword(parsed.data.password, user.password))) {
    return { ok: false as const, formError: "Email atau password salah.", values: { email: parsed.data.email } };
  }

  const membership = user.memberships[0];
  if (!membership) {
    return { ok: false as const, formError: "Akun belum tergabung dalam organisasi aktif.", values: { email: parsed.data.email } };
  }

  const session = await getSession(request.headers.get("Cookie"));
  session.set("userId", user.id);
  session.set("organizationId", membership.organizationId);
  return redirect(safeReturnTo(formData.get("returnTo")), {
    headers: { "Set-Cookie": await commitSession(session) },
  });
}

export async function registerAction(request: Request) {
  const formData = await request.formData();
  const parsed = registerSchema.safeParse({
    organizationName: formData.get("organizationName"),
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      ok: false as const,
      errors: parsed.error.flatten().fieldErrors,
      values: {
        organizationName: String(formData.get("organizationName") ?? ""),
        name: String(formData.get("name") ?? ""),
        email: String(formData.get("email") ?? ""),
      },
    };
  }

  const { organizationName, name, email, password } = parsed.data;
  const passwordHash = await hashPassword(password);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name, email, password: passwordHash },
        select: { id: true },
      });
      const organization = await tx.organization.create({
        data: { name: organizationName, email },
        select: { id: true },
      });
      const member = await tx.organizationMember.create({
        data: { userId: user.id, organizationId: organization.id },
        select: { id: true },
      });

      const permissionIds: string[] = [];
      for (const [code, module, permissionName] of DEFAULT_PERMISSIONS) {
        const permission = await tx.permission.upsert({
          where: { code },
          update: { module, name: permissionName },
          create: { code, module, name: permissionName },
          select: { id: true },
        });
        permissionIds.push(permission.id);
      }

      const ownerRole = await tx.role.create({
        data: {
          organizationId: organization.id,
          code: "OWNER",
          name: "Owner",
          description: "Pemilik dan administrator utama organisasi.",
          isDefault: true,
        },
        select: { id: true },
      });

      await tx.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({ roleId: ownerRole.id, permissionId })),
      });
      await tx.organizationMemberRole.create({
        data: { organizationMemberId: member.id, roleId: ownerRole.id },
      });

      return { userId: user.id, organizationId: organization.id };
    });

    const session = await getSession(request.headers.get("Cookie"));
    session.set("userId", result.userId);
    session.set("organizationId", result.organizationId);
    return redirect("/", { headers: { "Set-Cookie": await commitSession(session) } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false as const, formError: "Email sudah terdaftar.", values: { organizationName, name, email } };
    }
    throw error;
  }
}

export async function logoutAction(request: Request) {
  const session = await getSession(request.headers.get("Cookie"));
  return redirect("/login", { headers: { "Set-Cookie": await destroySession(session) } });
}
