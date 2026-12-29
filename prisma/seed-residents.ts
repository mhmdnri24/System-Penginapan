import "dotenv/config";
import { prisma } from "../app/lib/db.server";

async function main() {
  const actions = { view: "Lihat", create: "Tambah", update: "Ubah", delete: "Hapus" };

  const permissions = await Promise.all(
    Object.entries(actions).map(([action, label]) =>
      prisma.permission.upsert({
        where: { code: `residents.${action}` },
        update: {},
        create: { code: `residents.${action}`, module: "residents", name: `${label} penghuni` },
      }),
    ),
  );

  const roles = await prisma.role.findMany({
    where: { code: { in: ["owner", "admin"], mode: "insensitive" } },
  });

  await prisma.rolePermission.createMany({
    data: roles.flatMap((role) => permissions.map((p) => ({ roleId: role.id, permissionId: p.id }))),
    skipDuplicates: true,
  });

  console.log(`Permission residents.* diberikan ke ${roles.length} role.`);
}

main().finally(() => prisma.$disconnect());