import "dotenv/config";
import { prisma } from "../app/lib/db.server";

const ROOM_TYPES = [
  { key: "STD", name: "Standard", description: "Kasur single, kamar mandi dalam", capacity: 1, price: 1_200_000 },
  { key: "DLX", name: "Deluxe", description: "Kasur queen, AC, kamar mandi dalam", capacity: 2, price: 1_800_000 },
  { key: "VIP", name: "VIP", description: "Kasur king, AC, water heater, balkon", capacity: 2, price: 2_500_000 },
];

// tipe kamar per nomor urut di tiap lantai
const FLOOR_LAYOUT = ["STD", "STD", "STD", "DLX", "DLX", "VIP"];

const BUILDINGS = [
  { code: "A", name: "Gedung A", floors: 2 },
  { code: "B", name: "Gedung B", floors: 2 },
];

async function seedPermissions(organizationId: string) {
  const actions = [
    ["view", "Lihat kamar"],
    ["create", "Tambah kamar"],
    ["update", "Ubah kamar"],
    ["delete", "Hapus / nonaktifkan kamar"],
  ];

  const permissions = await Promise.all(
    actions.map(([action, name]) =>
      prisma.permission.upsert({
        where: { code: `rooms.${action}` },
        update: {},
        create: { code: `rooms.${action}`, module: "rooms", name },
      }),
    ),
  );

  const roles = await prisma.role.findMany({
    where: { organizationId, code: { in: ["owner", "admin"], mode: "insensitive" } },
  });

  await prisma.rolePermission.createMany({
    data: roles.flatMap((role) => permissions.map((p) => ({ roleId: role.id, permissionId: p.id }))),
    skipDuplicates: true,
  });

  console.log(`Permission rooms.* diberikan ke ${roles.length} role (owner/admin).`);
}

async function main() {
  const organization = process.env.SEED_ORG_ID
    ? await prisma.organization.findUnique({ where: { id: process.env.SEED_ORG_ID } })
    : await prisma.organization.findFirst({ orderBy: { createdAt: "asc" } });

  if (!organization) {
    throw new Error("Organisasi tidak ditemukan. Register akun dulu atau cek SEED_ORG_ID.");
  }

  const property = await prisma.property.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: "KOST-01" } },
    update: {},
    create: {
      organizationId: organization.id,
      code: "KOST-01",
      name: "Kost Harmoni",
      address: "Jl. Industri Raya No. 10",
      city: "Bekasi",
      province: "Jawa Barat",
      postalCode: "17530",
      settings: { create: {} }, // pakai default dari schema
    },
  });

  const types = new Map<string, { id: string; capacity: number; price: number }>();
  for (const t of ROOM_TYPES) {
    const type = await prisma.roomType.upsert({
      where: { propertyId_name: { propertyId: property.id, name: t.name } },
      update: {},
      create: { propertyId: property.id, name: t.name, description: t.description },
    });
    types.set(t.key, { id: type.id, capacity: t.capacity, price: t.price });
  }

  let total = 0;
  for (const b of BUILDINGS) {
    const building = await prisma.building.upsert({
      where: { propertyId_code: { propertyId: property.id, code: b.code } },
      update: {},
      create: { propertyId: property.id, code: b.code, name: b.name },
    });

    for (let floorNumber = 1; floorNumber <= b.floors; floorNumber++) {
      const floor = await prisma.floor.upsert({
        where: { buildingId_floorNumber: { buildingId: building.id, floorNumber } },
        update: {},
        create: { buildingId: building.id, floorNumber, name: `Lantai ${floorNumber}` },
      });

      for (const [index, key] of FLOOR_LAYOUT.entries()) {
        const type = types.get(key)!;
        const code = `${b.code}-${floorNumber}${String(index + 1).padStart(2, "0")}`;

        await prisma.room.upsert({
          where: { floorId_code: { floorId: floor.id, code } },
          update: {}, // data yang sudah diedit tidak ditimpa
          create: {
            floorId: floor.id,
            roomTypeId: type.id,
            code,
            capacity: type.capacity,
            monthlyPrice: type.price,
            depositAmount: type.price / 2,
          },
        });
        total++;
      }
    }
  }

  await seedPermissions(organization.id);
  console.log(`Selesai: ${BUILDINGS.length} gedung, ${total} kamar di ${property.name} (${organization.name}).`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());