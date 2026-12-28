import { redirect } from "react-router";
import { getSession,requireSession } from "./session.server";
import { prisma } from "./db.server";


export type AuthContext = {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  };
  organization: {
    id: string;
    name: string;
  };
  memberId: string;
  roles: Array<{ id: string; code: string; name: string }>;
  permissions: string[];
};

export async function getAuthContext(request: Request): Promise<AuthContext | null> {
  const cookieSession = await getSession(request.headers.get("Cookie"));
  const userId = cookieSession.get("userId");
  const organizationId = cookieSession.get("organizationId");
  if (typeof userId !== "string" || typeof organizationId !== "string") return null;

  const member = await prisma.organizationMember.findFirst({
    where: {
      userId,
      organizationId,
      isActive: true,
      user: { isActive: true },
      organization: { status: "active" },
    },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      organization: { select: { id: true, name: true } },
      roles: {
        where: { role: { isActive: true, organizationId } },
        include: {
          role: {
            include: {
              permissions: { include: { permission: { select: { code: true } } } },
            },
          },
        },
      },
    },
  });

  if (!member) return null;

  const roleList = member.roles.map(({ role }) => ({
    id: role.id,
    code: role.code,
    name: role.name,
  }));
  const permissionSet = new Set(
    member.roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code)),
  );

  // Owner adalah role sistem dengan akses penuh, termasuk permission katalog baru.
  if (roleList.some((role) => role.code === "OWNER")) {
    const allPermissions = await prisma.permission.findMany({ select: { code: true } });
    allPermissions.forEach(({ code }) => permissionSet.add(code));
  }

  return {
    user: member.user,
    organization: member.organization,
    memberId: member.id,
    roles: roleList,
    permissions: [...permissionSet],
  };
}

export async function requireUser(request: Request) {
  const { userId } = await requireSession(request);
  const auth = await getAuthContext(request);
  if (!auth) throw redirect("/login?reason=session-expired");
  // Keep the explicit identity check so stale/mismatched cookies cannot be used.
  if (auth.user.id !== userId) throw redirect("/login?reason=session-expired");
  return auth;
}

export async function requirePermission(request: Request, permissionCode: string) {
  const auth = await requireUser(request);
  if (!auth.permissions.includes(permissionCode)) {
    throw new Response("Anda tidak memiliki izin untuk mengakses halaman ini.", { status: 403 });
  }
  return auth;
}

export async function requireAnyPermission(request: Request, permissionCodes: string[]) {
  const auth = await requireUser(request);
  if (!permissionCodes.some((code) => auth.permissions.includes(code))) {
    throw new Response("Anda tidak memiliki izin untuk mengakses halaman ini.", { status: 403 });
  }
  return auth;
}

export async function requireRole(request: Request, roleCode: string) {
  const auth = await requireUser(request);
  if (!auth.roles.some((role) => role.code === roleCode)) {
    throw new Response("Role tidak memiliki akses ke halaman ini.", { status: 403 });
  }
  return auth;
}

export async function getOptionalUser(request: Request) {
  return getAuthContext(request);
}
