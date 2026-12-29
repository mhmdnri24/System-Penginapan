import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../app/generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL belum diatur.");

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

function dateOnly(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.SMART_LOCK_SEED_ALLOW_PRODUCTION !== "true") {
    throw new Error("Seed Smart Lock Testing ditolak di production. Set SMART_LOCK_SEED_ALLOW_PRODUCTION=true hanya jika benar-benar disengaja.");
  }

  const organizationId = process.env.SMART_LOCK_SEED_ORGANIZATION_ID?.trim();
  const requestedDeviceId = process.env.SMART_LOCK_SEED_DEVICE_ID?.trim();

  const organizations = await prisma.organization.findMany({
    where: organizationId ? { id: organizationId } : undefined,
    select: { id: true, name: true },
    take: 2,
  });

  if (organizations.length !== 1) {
    throw new Error(
      organizations.length === 0
        ? "Organization tidak ditemukan. Atur SMART_LOCK_SEED_ORGANIZATION_ID sesuai organization aktif."
        : "Ditemukan lebih dari satu organization. Atur SMART_LOCK_SEED_ORGANIZATION_ID agar fixture tidak masuk ke tenant yang salah.",
    );
  }

  const organization = organizations[0];

  // Never create a fake account, gateway, or online status. PIN issuance must use
  // a real TTLock device discovered through the connected account and a real online G2.
  const devices = await prisma.lockDevice.findMany({
    where: {
      ...(requestedDeviceId ? { id: requestedDeviceId } : {}),
      status: "active",
      account: {
        organizationId: organization.id,
        status: "active",
        provider: { code: "TTLOCK" },
      },
      gatewayLinks: {
        some: {
          isConnected: true,
          gateway: { onlineStatus: "online" },
        },
      },
    },
    select: {
      id: true,
      lockName: true,
      gatewayLinks: {
        where: { isConnected: true, gateway: { onlineStatus: "online" } },
        select: { gateway: { select: { gatewayName: true, externalGatewayId: true } } },
      },
      roomAssignments: {
        where: { isActive: true },
        select: { roomId: true, room: { select: { code: true } } },
      },
    },
  });

  if (devices.length === 0) {
    throw new Error(
      requestedDeviceId
        ? "Lock ID yang dipilih tidak ditemukan atau tidak memiliki gateway online. Jalankan sinkronisasi TTLock dan periksa status G2."
        : "Belum ada lock TTLock dengan gateway online. Hubungkan akun, jalankan sinkronisasi, lalu ulangi seed.",
    );
  }
  if (devices.length > 1) {
    throw new Error(
      "Ada beberapa lock dengan gateway online. Tentukan perangkat uji melalui SMART_LOCK_SEED_DEVICE_ID. Kandidat: " +
      devices.map((device) => `${device.id} (${device.lockName})`).join(", "),
    );
  }

  const device = devices[0];
  const today = dateOnly(new Date());
  const startDate = new Date(today);
  startDate.setUTCDate(startDate.getUTCDate() - 7);
  const endDate = new Date(today);
  endDate.setUTCDate(endDate.getUTCDate() + 90);

  const result = await prisma.$transaction(async (tx) => {
    const property = await tx.property.upsert({
      where: {
        organizationId_code: { organizationId: organization.id, code: "SL-TEST" },
      },
      create: {
        organizationId: organization.id,
        code: "SL-TEST",
        name: "Properti Uji Smart Lock",
        address: "Data simulasi untuk pengujian Smart Lock",
        city: "Jakarta",
        status: "active",
      },
      update: { name: "Properti Uji Smart Lock", status: "active" },
    });

    await tx.propertySetting.upsert({
      where: { propertyId: property.id },
      create: { propertyId: property.id, timezone: "Asia/Jakarta" },
      update: { timezone: "Asia/Jakarta" },
    });

    const roomType = await tx.roomType.upsert({
      where: { propertyId_name: { propertyId: property.id, name: "Smart Lock Test" } },
      create: { propertyId: property.id, name: "Smart Lock Test", description: "Tipe kamar khusus pengujian integrasi TTLock." },
      update: { description: "Tipe kamar khusus pengujian integrasi TTLock." },
    });

    const building = await tx.building.upsert({
      where: { propertyId_code: { propertyId: property.id, code: "SL-B1" } },
      create: { propertyId: property.id, code: "SL-B1", name: "Gedung Uji Smart Lock" },
      update: { name: "Gedung Uji Smart Lock" },
    });

    const floor = await tx.floor.upsert({
      where: { buildingId_floorNumber: { buildingId: building.id, floorNumber: 1 } },
      create: { buildingId: building.id, floorNumber: 1, name: "Lantai Uji" },
      update: { name: "Lantai Uji" },
    });

    const room = await tx.room.upsert({
      where: { floorId_code: { floorId: floor.id, code: "SL-TEST-01" } },
      create: {
        floorId: floor.id,
        roomTypeId: roomType.id,
        code: "SL-TEST-01",
        name: "Kamar Uji Smart Lock",
        capacity: 2,
        monthlyPrice: "1000000",
        depositAmount: "0",
        status: "active",
      },
      update: {
        roomTypeId: roomType.id,
        name: "Kamar Uji Smart Lock",
        status: "active",
      },
    });

    const resident = await tx.resident.upsert({
      where: {
        organizationId_residentCode: {
          organizationId: organization.id,
          residentCode: "RES-SL-TEST",
        },
      },
      create: {
        organizationId: organization.id,
        residentCode: "RES-SL-TEST",
        fullName: "Penghuni Uji Smart Lock",
        phone: null,
        email: null,
        status: "active",
      },
      update: { fullName: "Penghuni Uji Smart Lock", status: "active" },
    });

    const rental = await tx.rental.upsert({
      where: {
        organizationId_rentalCode: {
          organizationId: organization.id,
          rentalCode: "RNT-SL-TEST",
        },
      },
      create: {
        organizationId: organization.id,
        propertyId: property.id,
        roomId: room.id,
        rentalCode: "RNT-SL-TEST",
        startDate,
        endDate,
        rentalPrice: "1000000",
        depositAmount: "0",
        status: "active",
        notes: "SEED TEST: rental simulasi untuk pengujian penerbitan PIN TTLock. Bukan transaksi sewa nyata.",
      },
      update: {
        propertyId: property.id,
        roomId: room.id,
        startDate,
        endDate,
        rentalPrice: "1000000",
        status: "active",
        notes: "SEED TEST: rental simulasi untuk pengujian penerbitan PIN TTLock. Bukan transaksi sewa nyata.",
      },
    });

    const rentalResident = await tx.rentalResident.upsert({
      where: { rentalId_residentId: { rentalId: rental.id, residentId: resident.id } },
      create: {
        rentalId: rental.id,
        residentId: resident.id,
        isPrimary: true,
        status: "active",
        joinedAt: today,
      },
      update: { isPrimary: true, status: "active", leftAt: null },
    });

    const activeAssignment = await tx.lockDeviceRoom.findFirst({
      where: { lockDeviceId: device.id, isActive: true },
      select: { id: true, roomId: true, room: { select: { code: true } } },
    });

    if (activeAssignment && activeAssignment.roomId !== room.id) {
      throw new Error(
        `Lock ${device.lockName} sudah dipetakan ke kamar ${activeAssignment.room.code}. Seed tidak akan memindahkan lock aktif secara otomatis. Gunakan lock khusus pengujian atau nonaktifkan pemetaan lama secara sadar.`,
      );
    }

    const lockRoom = activeAssignment ?? await tx.lockDeviceRoom.create({
      data: { lockDeviceId: device.id, roomId: room.id, deviceRole: "main_door", isActive: true },
      select: { id: true, roomId: true },
    });

    return {
      propertyId: property.id,
      roomId: room.id,
      roomCode: room.code,
      residentId: resident.id,
      residentName: resident.fullName,
      rentalId: rental.id,
      rentalCode: rental.rentalCode,
      rentalResidentId: rentalResident.id,
      startDate,
      endDate,
      lockDeviceId: device.id,
      lockName: device.lockName,
      lockRoomAssignmentId: lockRoom.id,
    };
  });

  console.log("\nSmart Lock test fixture siap:");
  console.log(JSON.stringify({
    organization: organization.name,
    ...result,
    gateway: device.gatewayLinks[0]?.gateway,
    nextStep: "Buka Smart Lock Management > Access & PIN. Pilih lock dan penghuni RES-SL-TEST.",
  }, null, 2));
}

main()
  .catch((error) => {
    console.error("Gagal membuat fixture Smart Lock:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
