import "dotenv/config";
import { prisma } from "../app/lib/db.server";

async function main() {
  const definitions = [
    { code: "utilities.view", module: "utilities", name: "Lihat utilitas" },
    { code: "utilities.manage", module: "utilities", name: "Kelola konfigurasi, meter, dan pencatatan utilitas" },
  ];
  const permissions = await Promise.all(definitions.map((item) => prisma.permission.upsert({
    where: { code: item.code },
    update: { module: item.module, name: item.name },
    create: item,
  })));
  const organizations = await prisma.organization.findMany({ select: { id: true } });
  let assigned = 0;
  for (const organization of organizations) {
    const roles = await prisma.role.findMany({
      where: { organizationId: organization.id, code: { in: ["owner", "admin"], mode: "insensitive" } },
      select: { id: true },
    });
    const result = await prisma.rolePermission.createMany({
      data: roles.flatMap((role) => permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id }))),
      skipDuplicates: true,
    });
    assigned += result.count;
  }
  console.log(`Permission utilitas tersedia; ${assigned} penugasan permission ditambahkan ke role owner/admin.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
