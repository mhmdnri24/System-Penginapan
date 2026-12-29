import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/db.server";
import { userCreateSchema, userListQuerySchema, userProfileSchema } from "../schemas/user-schema";
import { UserDomainError, type UserActorContext, type UserRecord } from "../types/user-types";
import { hashPassword } from "../../../lib/password.server";

const memberInclude = {
  user: { select: { id: true, name: true, email: true, phone: true, isActive: true } },
  roles: { include: { role: { select: { id: true, code: true, name: true } } } },
} satisfies Prisma.OrganizationMemberInclude;

function toRecord(member: Prisma.OrganizationMemberGetPayload<{ include: typeof memberInclude }>): UserRecord {
  return {
    id: member.id,
    isActive: member.isActive,
    createdAt: member.createdAt.toISOString(),
    user: member.user,
    roles: member.roles.map(({ role }) => role),
  };
}

function logActivity(
  tx: Prisma.TransactionClient,
  actor: UserActorContext,
  action: string,
  entityId: string,
  description: string,
) {
  return tx.activityLog.create({
    data: {
      organizationId: actor.organizationId,
      userId: actor.userId,
      action,
      entityType: "OrganizationMember",
      entityId,
      description,
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    },
  });
}

const isPrismaError = (err: unknown, code: string) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;

export async function listUsers(actor: UserActorContext, rawQuery: unknown) {
  const query = userListQuerySchema.parse(rawQuery);
  const base: Prisma.OrganizationMemberWhereInput = { organizationId: actor.organizationId };
  const search = { contains: query.search, mode: "insensitive" as const };
  const where: Prisma.OrganizationMemberWhereInput = {
    ...base,
    ...(query.status === "active"
      ? { isActive: true, user: { isActive: true } }
      : query.status === "inactive"
        ? { OR: [{ isActive: false }, { user: { isActive: false } }] }
        : {}),
    ...(query.search
      ? { user: { ...(query.status === "active" ? { isActive: true } : {}), OR: [{ name: search }, { email: search }, { phone: search }] } }
      : {}),
  };

  const [rows, total, active, inactive, roles] = await Promise.all([
    prisma.organizationMember.findMany({
      where,
      include: memberInclude,
      orderBy: [{ createdAt: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.organizationMember.count({ where }),
    prisma.organizationMember.count({ where: { ...base, isActive: true, user: { isActive: true } } }),
    prisma.organizationMember.count({ where: { ...base, OR: [{ isActive: false }, { user: { isActive: false } }] } }),
    prisma.role.findMany({
      where: { organizationId: actor.organizationId, isActive: true, code: { not: "OWNER" } },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true },
    }),
  ]);

  return {
    items: rows.map(toRecord),
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    statistics: { total: active + inactive, active, inactive },
    roles,
  };
}

export async function getUserById(actor: UserActorContext, memberId: string) {
  const member = await prisma.organizationMember.findFirst({
    where: { id: memberId, organizationId: actor.organizationId },
    include: memberInclude,
  });
  if (!member) throw new UserDomainError("NOT_FOUND", "Pengguna tidak ditemukan pada organisasi ini.", 404);
  return toRecord(member);
}

export async function getUserFormOptions(actor: UserActorContext) {
  const roles = await prisma.role.findMany({
    where: { organizationId: actor.organizationId, isActive: true, code: { not: "OWNER" } },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true },
  });
  return { roles };
}

export async function createUser(actor: UserActorContext, rawInput: unknown) {
  const input = userCreateSchema.parse(rawInput);
  const role = await prisma.role.findFirst({
    where: { id: input.roleId, organizationId: actor.organizationId, isActive: true, code: { not: "OWNER" } },
    select: { id: true },
  });
  if (!role) throw new UserDomainError("INVALID_ROLE", "Role yang dipilih tidak valid.", 400);

  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, isActive: true },
  });
  if (existingUser && !existingUser.isActive) {
    throw new UserDomainError("VALIDATION_ERROR", "Akun ini sedang dinonaktifkan secara global dan tidak dapat ditambahkan.", 409);
  }
  if (!existingUser && input.password.length < 8) {
    throw new UserDomainError("VALIDATION_ERROR", "Password minimal 8 karakter untuk akun baru.", 400);
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const user = existingUser
        ? existingUser
        : await tx.user.create({
            data: { name: input.name, email: input.email, password: await hashPassword(input.password) },
            select: { id: true },
          });
      const priorMember = await tx.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId: actor.organizationId, userId: user.id } },
        select: { id: true, isActive: true },
      });
      if (priorMember?.isActive) {
        throw new UserDomainError("DUPLICATE", "Pengguna ini sudah menjadi anggota organisasi.", 409);
      }
      const member = priorMember
        ? await tx.organizationMember.update({ where: { id: priorMember.id }, data: { isActive: true }, select: { id: true } })
        : await tx.organizationMember.create({
            data: { organizationId: actor.organizationId, userId: user.id },
            select: { id: true },
          });
      await tx.organizationMemberRole.deleteMany({ where: { organizationMemberId: member.id } });
      await tx.organizationMemberRole.create({ data: { organizationMemberId: member.id, roleId: role.id } });
      await logActivity(tx, actor, priorMember ? "user.membership_restored" : "user.added", member.id, "Menambahkan pengguna ke organisasi.");
      return member;
    });
  } catch (err) {
    if (err instanceof UserDomainError) throw err;
    if (isPrismaError(err, "P2002")) {
      throw new UserDomainError("DUPLICATE", "Email atau keanggotaan pengguna sudah terdaftar.", 409);
    }
    throw err;
  }
}

export async function updateUserProfile(actor: UserActorContext, memberId: string, rawInput: unknown) {
  const input = userProfileSchema.parse(rawInput);
  const member = await getUserById(actor, memberId);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: member.user.id }, data: input });
    await logActivity(tx, actor, "user.profile_updated", memberId, "Memperbarui profil pengguna " + member.user.email);
  });
}

export async function assignUserRole(actor: UserActorContext, memberId: string, roleId: string) {
  if (memberId === actor.memberId) {
    throw new UserDomainError("PROTECTED", "Role akun yang sedang digunakan tidak dapat diubah dari halaman ini.", 403);
  }
  const [member, role] = await Promise.all([
    prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId: actor.organizationId },
      include: { roles: { include: { role: { select: { code: true } } } } },
    }),
    prisma.role.findFirst({
      where: { id: roleId, organizationId: actor.organizationId, isActive: true, code: { not: "OWNER" } },
      select: { id: true },
    }),
  ]);
  if (!member || !role) throw new UserDomainError("NOT_FOUND", "Pengguna atau role tidak ditemukan.", 404);
  if (member.roles.some(({ role: item }) => item.code === "OWNER")) {
    throw new UserDomainError("PROTECTED", "Role Owner tidak dapat diganti.", 403);
  }
  await prisma.$transaction(async (tx) => {
    await tx.organizationMemberRole.deleteMany({ where: { organizationMemberId: member.id } });
    await tx.organizationMemberRole.create({ data: { organizationMemberId: member.id, roleId: role.id } });
    await logActivity(tx, actor, "user.role_changed", memberId, "Mengubah role anggota organisasi.");
  });
}

export async function setUserMembershipStatus(actor: UserActorContext, memberId: string, isActive: boolean) {
  if (memberId === actor.memberId) {
    throw new UserDomainError("PROTECTED", "Anda tidak dapat menonaktifkan keanggotaan sendiri.", 403);
  }
  const member = await prisma.organizationMember.findFirst({
    where: { id: memberId, organizationId: actor.organizationId },
    include: { roles: { include: { role: { select: { code: true } } } }, user: { select: { name: true } } },
  });
  if (!member) throw new UserDomainError("NOT_FOUND", "Keanggotaan tidak ditemukan.", 404);
  if (member.roles.some(({ role }) => role.code === "OWNER")) {
    throw new UserDomainError("PROTECTED", "Keanggotaan Owner tidak dapat dinonaktifkan dari halaman ini.", 403);
  }
  await prisma.$transaction(async (tx) => {
    await tx.organizationMember.update({ where: { id: member.id }, data: { isActive } });
    await logActivity(tx, actor, isActive ? "user.membership_activated" : "user.membership_deactivated", memberId,
      (isActive ? "Mengaktifkan " : "Menonaktifkan ") + "keanggotaan " + member.user.name + ".");
  });
}
