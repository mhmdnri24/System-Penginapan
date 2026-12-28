import {
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import type { Route } from "./+types/users";
import { PageHeader } from "../components/page-header";
import {
  Badge,
  Button,
  Card,
  DataTable,
  Field,
  Input,
  Select,
  Alert,
} from "../components/ui";
import type { Column } from "../components/ui/data-table";
import { requirePermission } from "../lib/auth.server";
import { prisma } from "../lib/db.server";
import { hashPassword } from "../lib/password.server";

export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requirePermission(request, "users.view");
  const [members, roles] = await Promise.all([
    prisma.organizationMember.findMany({
      where: { organizationId: auth.organization.id },
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isActive: true,
          },
        },
        roles: {
          include: { role: { select: { id: true, code: true, name: true } } },
        },
      },
    }),
    prisma.role.findMany({
      where: {
        organizationId: auth.organization.id,
        isActive: true,
        code: { not: "OWNER" },
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true },
    }),
  ]);

  return {
    members: members.map((member) => ({
      id: member.id,
      isActive: member.isActive,
      user: member.user,
      roles: member.roles.map(({ role }) => role),
    })),
    roles,
    currentMemberId: auth.memberId,
    canManage: auth.permissions.includes("users.manage"),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const auth = await requirePermission(request, "users.manage");
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  if (intent === "create") {
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "")
      .trim()
      .toLowerCase();
    const password = String(formData.get("password") ?? "");
    const roleId = String(formData.get("roleId") ?? "");
    if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email)) {
      return { ok: false, message: "Nama dan email harus diisi dengan benar." };
    }
    const role = await prisma.role.findFirst({
      where: {
        id: roleId,
        organizationId: auth.organization.id,
        isActive: true,
        code: { not: "OWNER" },
      },
      select: { id: true },
    });
    if (!role) return { ok: false, message: "Role yang dipilih tidak valid." };

    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true, isActive: true },
    });
    if (existingUser && !existingUser.isActive)
      return {
        ok: false,
        message: "Akun ini sedang dinonaktifkan secara global.",
      };
    if (!existingUser && password.length < 8)
      return { ok: false, message: "Password minimal 8 karakter." };
    const passwordHash = existingUser ? null : await hashPassword(password);
    try {
      await prisma.$transaction(async (tx) => {
        const user = existingUser
          ? existingUser
          : await tx.user.create({
              data: { name, email, password: passwordHash! },
              select: { id: true },
            });
        const member = await tx.organizationMember.upsert({
          where: {
            organizationId_userId: {
              organizationId: auth.organization.id,
              userId: user.id,
            },
          },
          update: { isActive: true },
          create: { organizationId: auth.organization.id, userId: user.id },
          select: { id: true },
        });
        await tx.organizationMemberRole.deleteMany({
          where: { organizationMemberId: member.id },
        });
        await tx.organizationMemberRole.create({
          data: { organizationMemberId: member.id, roleId: role.id },
        });
      });
      return { ok: true, message: "User berhasil ditambahkan ke organisasi." };
    } catch {
      return {
        ok: false,
        message:
          "User gagal ditambahkan. Periksa kembali data yang dimasukkan.",
      };
    }
  }

  if (intent === "update-profile") {
    const memberId = String(formData.get("memberId") ?? "");
    const name = String(formData.get("name") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();
    if (name.length < 2)
      return { ok: false, message: "Nama pengguna minimal 2 karakter." };
    const member = await prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId: auth.organization.id },
      select: { userId: true },
    });
    if (!member) return { ok: false, message: "Anggota tidak ditemukan." };
    await prisma.user.update({
      where: { id: member.userId },
      data: { name, phone: phone || null },
    });
    return { ok: true, message: "Profil pengguna berhasil diperbarui." };
  }

  if (intent === "assign-role") {
    const memberId = String(formData.get("memberId") ?? "");
    const roleId = String(formData.get("roleId") ?? "");
    if (memberId === auth.memberId)
      return {
        ok: false,
        message:
          "Role akun yang sedang digunakan tidak dapat diubah dari halaman ini.",
      };
    const [member, role] = await Promise.all([
      prisma.organizationMember.findFirst({
        where: { id: memberId, organizationId: auth.organization.id },
        select: {
          id: true,
          roles: { include: { role: { select: { code: true } } } },
        },
      }),
      prisma.role.findFirst({
        where: {
          id: roleId,
          organizationId: auth.organization.id,
          isActive: true,
          code: { not: "OWNER" },
        },
        select: { id: true },
      }),
    ]);
    if (!member || !role)
      return { ok: false, message: "User atau role tidak ditemukan." };
    if (
      member.roles.some(({ role: memberRole }) => memberRole.code === "OWNER")
    )
      return { ok: false, message: "Role Owner tidak dapat diganti." };
    await prisma.$transaction([
      prisma.organizationMemberRole.deleteMany({
        where: { organizationMemberId: member.id },
      }),
      prisma.organizationMemberRole.create({
        data: { organizationMemberId: member.id, roleId: role.id },
      }),
    ]);
    return { ok: true, message: "Role user berhasil diperbarui." };
  }

  if (intent === "toggle-status") {
    const memberId = String(formData.get("memberId") ?? "");
    const isActive = formData.get("isActive") === "true";
    if (memberId === auth.memberId)
      return {
        ok: false,
        message: "Kamu tidak dapat menonaktifkan keanggotaan sendiri.",
      };
    const member = await prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId: auth.organization.id },
      select: {
        id: true,
        roles: { include: { role: { select: { code: true } } } },
      },
    });
    if (!member) return { ok: false, message: "Keanggotaan tidak ditemukan." };
    if (member.roles.some(({ role }) => role.code === "OWNER"))
      return {
        ok: false,
        message:
          "Keanggotaan Owner tidak dapat dinonaktifkan dari halaman ini.",
      };
    await prisma.organizationMember.update({
      where: { id: member.id },
      data: { isActive },
    });
    return {
      ok: true,
      message: isActive
        ? "Keanggotaan diaktifkan."
        : "Keanggotaan dinonaktifkan.",
    };
  }

  return { ok: false, message: "Aksi tidak dikenal." };
}

type MemberRow = Awaited<ReturnType<typeof loader>>["members"][number];

export default function UsersRoute() {
  const { members, roles, currentMemberId, canManage } =
    useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const columns: Column<MemberRow>[] = [
    {
      key: "user",
      header: "Pengguna",
      cell: (row) => (
        <div>
          <p className="font-semibold text-stone-800">{row.user.name}</p>
          <p className="text-xs text-stone-500">{row.user.email}</p>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.roles.length ? (
            row.roles.map((role) => (
              <Badge
                key={role.id}
                tone={role.code === "OWNER" ? "brand" : "mint"}
              >
                {role.name}
              </Badge>
            ))
          ) : (
            <Badge tone="neutral">Belum ada role</Badge>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => (
        <Badge tone={row.isActive && row.user.isActive ? "mint" : "blush"} dot>
          {row.isActive && row.user.isActive ? "Aktif" : "Nonaktif"}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Pengaturan",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <>
              <details className="relative">
                <summary className="cursor-pointer list-none rounded-lg soft px-3 py-2 text-xs font-semibold text-brand">
                  Edit profil
                </summary>
                <div className="absolute right-0 z-20 mt-2 w-64 rounded-2xl raised p-3">
                  <Form method="post" className="space-y-2">
                    <input type="hidden" name="intent" value="update-profile" />
                    <input type="hidden" name="memberId" value={row.id} />
                    <Field label="Nama">
                      <Input
                        name="name"
                        defaultValue={row.user.name}
                        required
                        minLength={2}
                      />
                    </Field>
                    <Field label="Telepon">
                      <Input
                        name="phone"
                        defaultValue={row.user.phone ?? ""}
                        placeholder="08xxxxxxxxxx"
                      />
                    </Field>
                    <Button
                      type="submit"
                      size="sm"
                      className="w-full"
                      disabled={busy}
                    >
                      Simpan Profil
                    </Button>
                  </Form>
                </div>
              </details>
            </>
          )}
          {canManage &&
            row.id !== currentMemberId &&
            !row.roles.some((role) => role.code === "OWNER") && (
              <>
                {roles.length > 0 && (
                  <Form method="post" className="flex items-center gap-2">
                    <input type="hidden" name="intent" value="assign-role" />
                    <input type="hidden" name="memberId" value={row.id} />
                    <Select
                      name="roleId"
                      defaultValue={row.roles[0]?.id ?? ""}
                      className="min-w-36 py-1.5"
                    >
                      <option value="" disabled>
                        Pilih role
                      </option>
                      {roles.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.name}
                        </option>
                      ))}
                    </Select>
                    <Button
                      size="sm"
                      variant="secondary"
                      type="submit"
                      disabled={busy}
                    >
                      Simpan
                    </Button>
                  </Form>
                )}
                {row.user.isActive ? (
                  <Form method="post">
                    <input type="hidden" name="intent" value="toggle-status" />
                    <input type="hidden" name="memberId" value={row.id} />
                    <input
                      type="hidden"
                      name="isActive"
                      value={String(!row.isActive)}
                    />
                    <Button
                      size="sm"
                      variant={row.isActive ? "danger" : "secondary"}
                      type="submit"
                      disabled={busy}
                    >
                      {row.isActive ? "Nonaktifkan" : "Aktifkan"}
                    </Button>
                  </Form>
                ) : (
                  <Badge tone="blush">Akun nonaktif global</Badge>
                )}
              </>
            )}
          {row.id === currentMemberId && (
            <span className="text-xs text-stone-500">Akun saat ini</span>
          )}
          {row.id !== currentMemberId &&
            row.roles.some((role) => role.code === "OWNER") && (
              <Badge tone="brand">Owner dilindungi</Badge>
            )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen User"
        description="Kelola anggota dan hak akses pengguna dalam organisasi."
      />
      {actionData?.message && (
        <Alert
          tone={actionData.ok ? "success" : "danger"}
          title={actionData.message}
        />
      )}
      {canManage && (
        <Card>
          <h2 className="font-bold text-brand mb-4">Tambah anggota</h2>
          <Form
            method="post"
            className="grid gap-4 md:grid-cols-2 xl:grid-cols-5 items-end"
          >
            <input type="hidden" name="intent" value="create" />
            <Field label="Nama pengguna" required>
              <Input
                name="name"
                placeholder="Nama lengkap"
                required
                minLength={2}
              />
            </Field>
            <Field label="Email" required>
              <Input
                name="email"
                type="email"
                placeholder="nama@email.com"
                required
              />
            </Field>
            <Field
              label="Password awal"
              // hint="Digunakan hanya jika email belum terdaftar."
            >
              <Input
                name="password"
                type="password"
                placeholder="Min. 8 karakter jika user baru"
                minLength={8}
              />
            </Field>
            <Field label="Role" required>
              <Select name="roleId" required defaultValue="">
                <option value="" disabled>
                  Pilih role
                </option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" loading={busy}>
              Tambah User
            </Button>
          </Form>
          {roles.length === 0 && (
            <p className="mt-3 text-xs text-amber-700">
              Belum ada role selain Owner. Buat role terlebih dahulu pada menu
              Role & Permission.
            </p>
          )}
        </Card>
      )}
      <Card padded={false} className="overflow-hidden">
        <div className="p-5 pb-2">
          <h2 className="font-bold text-brand">Daftar anggota</h2>
          <p className="text-xs text-stone-500 mt-1">
            {members.length} anggota pada organisasi ini.
          </p>
        </div>
        <div className="p-4 pt-2">
          <DataTable
            columns={columns}
            data={members}
            getRowId={(row) => row.id}
            pageSize={8}
            itemLabel="anggota"
            minWidth={850}
          />
        </div>
      </Card>
    </div>
  );
}
