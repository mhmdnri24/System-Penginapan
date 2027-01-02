import { randomInt, randomUUID } from "node:crypto";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/db.server";
import { decryptSecret, encryptSecret } from "../security/token-crypto.server";
import {
  isTTLockConfigured,
  refreshTTLockToken,
  requestTTLockToken,
  ttlockGet,
  ttlockPost,
  type TTLockGateway,
  type TTLockGatewayDevice,
  type TTLockLock,
  type TTLockPage,
} from "../providers/ttlock/ttlock-client.server";

export type SmartLockActor = {
  organizationId: string;
  userId: string;
  ipAddress?: string;
  userAgent?: string;
};

export class SmartLockDomainError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = "SmartLockDomainError";
  }
}

function audit(
  tx: Prisma.TransactionClient,
  actor: SmartLockActor,
  action: string,
  entityType: string,
  entityId: string,
  description: string,
) {
  return tx.activityLog.create({
    data: {
      organizationId: actor.organizationId,
      userId: actor.userId,
      action,
      entityType,
      entityId,
      description,
      ipAddress: actor.ipAddress ?? null,
      userAgent: actor.userAgent ?? null,
    },
  });
}

export async function getSmartLockDashboard(actor: SmartLockActor) {
  const now = new Date();
  await prisma.$transaction([
    prisma.lockCredential.updateMany({
      where: {
        status: "active",
        validUntil: { lte: now },
        lockDevice: { account: { organizationId: actor.organizationId } },
      },
      data: {
        status: "expired",
        metadata: { expiredAt: now.toISOString() },
      },
    }),
    prisma.accessGrant.updateMany({
      where: {
        status: "active",
        validUntil: { lte: now },
        rental: { organizationId: actor.organizationId },
        lockDevice: { account: { organizationId: actor.organizationId } },
      },
      data: { status: "expired" },
    }),
  ]);
  const [
    accounts,
    devices,
    gateways,
    rooms,
    recentEvents,
    recentCommands,
    activeRentalResidents,
    accessGrants,
  ] = await Promise.all([
    prisma.lockAccount.findMany({
      where: {
        organizationId: actor.organizationId,
        provider: { code: "TTLOCK" },
      },
      include: {
        provider: { select: { name: true, code: true } },
        _count: { select: { devices: true, gateways: true, webhooks: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.lockDevice.findMany({
      where: { account: { organizationId: actor.organizationId } },
      include: {
        account: { select: { accountName: true } },
        roomAssignments: {
          where: { isActive: true },
          include: {
            room: {
              select: {
                code: true,
                name: true,
                floor: {
                  select: {
                    name: true,
                    floorNumber: true,
                    building: {
                      select: {
                        name: true,
                        property: { select: { name: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        gatewayLinks: {
          where: { isConnected: true },
          include: {
            gateway: {
              select: {
                gatewayName: true,
                gatewayMac: true,
                onlineStatus: true,
              },
            },
          },
        },
        _count: { select: { credentials: true, events: true } },
      },
      orderBy: [{ status: "asc" }, { lockName: "asc" }],
    }),
    prisma.lockGateway.findMany({
      where: { account: { organizationId: actor.organizationId } },
      include: { _count: { select: { deviceLinks: true } } },
      orderBy: [{ onlineStatus: "asc" }, { gatewayName: "asc" }],
    }),
    prisma.room.findMany({
      where: {
        floor: {
          building: { property: { organizationId: actor.organizationId } },
        },
      },
      select: {
        id: true,
        code: true,
        name: true,
        floor: {
          select: {
            name: true,
            floorNumber: true,
            building: {
              select: { name: true, property: { select: { name: true } } },
            },
          },
        },
      },
      orderBy: [
        { floor: { building: { property: { name: "asc" } } } },
        { code: "asc" },
      ],
    }),
    prisma.lockEvent.findMany({
      where: {
        lockDevice: { account: { organizationId: actor.organizationId } },
      },
      include: {
        lockDevice: { select: { lockName: true, externalLockId: true } },
      },
      orderBy: { eventAt: "desc" },
      take: 12,
    }),
    prisma.lockCommand.findMany({
      where: {
        lockDevice: { account: { organizationId: actor.organizationId } },
      },
      include: { lockDevice: { select: { lockName: true } } },
      orderBy: { requestedAt: "desc" },
      take: 8,
    }),
    prisma.rentalResident.findMany({
      where: {
        status: "active",
        leftAt: null,
        resident: { status: "active", organizationId: actor.organizationId },
        rental: { organizationId: actor.organizationId, status: "active" },
      },
      include: {
        resident: { select: { fullName: true, residentCode: true } },
        rental: {
          select: {
            id: true,
            rentalCode: true,
            startDate: true,
            endDate: true,
            property: { select: { settings: { select: { timezone: true } } } },
            room: { select: { code: true } },
          },
        },
      },
      orderBy: [{ rental: { rentalCode: "asc" } }, { isPrimary: "desc" }],
    }),
    prisma.accessGrant.findMany({
      where: {
        rental: { organizationId: actor.organizationId },
        lockDevice: { account: { organizationId: actor.organizationId } },
      },
      include: {
        resident: { select: { fullName: true, residentCode: true } },
        rental: { select: { rentalCode: true } },
        lockDevice: { select: { lockName: true } },
        credentials: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            credentialName: true,
            status: true,
            validFrom: true,
            validUntil: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return {
    configured: isTTLockConfigured(),
    accounts: accounts.map((account) => ({
      id: account.id,
      accountName: account.accountName,
      externalUserId: account.externalUserId,
      status: account.status,
      tokenExpiresAt: account.tokenExpiresAt,
      providerName: account.provider.name,
      counts: account._count,
    })),
    devices: devices.map((device) => ({
      id: device.id,
      externalLockId: device.externalLockId,
      lockName: device.lockName,
      modelNumber: device.modelNumber,
      batteryLevel: device.batteryLevel,
      onlineStatus: device.onlineStatus,
      status: device.status,
      accountName: device.account.accountName,
      credentialCount: device._count.credentials,
      eventCount: device._count.events,
      gateways: device.gatewayLinks.map((link) => ({
        name: link.gateway.gatewayName,
        mac: link.gateway.gatewayMac,
        onlineStatus: link.gateway.onlineStatus,
        rssi: link.rssi,
      })),
      rooms: device.roomAssignments.map((assignment) => ({
        assignmentId: assignment.id,
        roomCode: assignment.room.code,
        roomName: assignment.room.name,
        propertyName: assignment.room.floor.building.property.name,
        buildingName: assignment.room.floor.building.name,
        floorName:
          assignment.room.floor.name ||
          `Lantai ${assignment.room.floor.floorNumber}`,
      })),
    })),
    gateways: gateways.map((gateway) => ({
      id: gateway.id,
      externalGatewayId: gateway.externalGatewayId,
      gatewayName: gateway.gatewayName,
      gatewayMac: gateway.gatewayMac,
      gatewayVersion: gateway.gatewayVersion,
      firmwareVersion: gateway.firmwareVersion,
      onlineStatus: gateway.onlineStatus,
      lastSyncedAt: gateway.lastSyncedAt,
      connectedDeviceCount: gateway._count.deviceLinks,
    })),
    rooms: rooms.map((room) => ({
      id: room.id,
      label: [
        room.floor.building.property.name,
        room.floor.building.name,
        room.floor.name || `Lantai ${room.floor.floorNumber}`,
        room.code,
      ].join(" · "),
    })),
    recentEvents: recentEvents.map((event) => ({
      id: event.id,
      lockName: event.lockDevice.lockName,
      eventType: event.eventType,
      eventAt: event.eventAt,
      isAuthorized: event.isAuthorized,
      direction: event.direction,
    })),
    recentCommands: recentCommands.map((command) => ({
      id: command.id,
      lockName: command.lockDevice.lockName,
      commandType: command.commandType,
      status: command.status,
      requestedAt: command.requestedAt,
      errorMessage: command.errorMessage,
    })),
    activeRentalResidents: activeRentalResidents.map((link) => ({
      id: link.id,
      residentName: link.resident.fullName,
      residentCode: link.resident.residentCode,
      rentalCode: link.rental.rentalCode,
      roomCode: link.rental.room.code,
      startDate: link.rental.startDate,
      endDate: link.rental.endDate,
    })),
    accessGrants: accessGrants.map((grant) => ({
      id: grant.id,
      residentName: grant.resident.fullName,
      residentCode: grant.resident.residentCode,
      rentalCode: grant.rental.rentalCode,
      lockName: grant.lockDevice.lockName,
      status: grant.status,
      validFrom: grant.validFrom,
      validUntil: grant.validUntil,
      credential: grant.credentials[0] ?? null,
    })),
    statistics: {
      accounts: accounts.length,
      devices: devices.length,
      onlineDevices: devices.filter(
        (device) => device.onlineStatus === "online",
      ).length,
      gateways: gateways.length,
      onlineGateways: gateways.filter(
        (gateway) => gateway.onlineStatus === "online",
      ).length,
      assignedDevices: devices.filter(
        (device) => device.roomAssignments.length > 0,
      ).length,
      unassignedDevices: devices.filter(
        (device) => device.roomAssignments.length === 0,
      ).length,
    },
  };
}

export async function connectTTLockAccount(
  actor: SmartLockActor,
  raw: {
    accountName: string;
    username: string;
    password: string;
  },
) {
  if (!isTTLockConfigured()) {
    throw new SmartLockDomainError(
      "Konfigurasi TTLock server belum lengkap. Periksa environment variables.",
      503,
    );
  }
  const accountName = raw.accountName.trim();
  const username = raw.username.trim();
  if (!accountName || !username || !raw.password) {
    throw new SmartLockDomainError(
      "Nama akun, username TTLock, dan password wajib diisi.",
    );
  }

  let token;
  try {
    token = await requestTTLockToken(username, raw.password);
  } catch (error) {
    console.log(error,'error ttlock')
    throw new SmartLockDomainError(
      error instanceof Error ? error.message : "Autentikasi TTLock gagal.",
      400,
    );
  }

  const provider = await prisma.lockProvider.upsert({
    where: { code: "TTLOCK" },
    create: { code: "TTLOCK", name: "TTLock", status: "active" },
    update: { name: "TTLock", status: "active" },
  });
  const existing = await prisma.lockAccount.findFirst({
    where: { organizationId: actor.organizationId, providerId: provider.id },
    select: { id: true },
  });
  const tokenData = {
    externalUserId: token.uid == null ? null : String(token.uid),
    accessTokenEncrypted: encryptSecret(token.access_token),
    refreshTokenEncrypted: encryptSecret(token.refresh_token),
    tokenExpiresAt: new Date(Date.now() + token.expires_in * 1000),
    accountName,
    status: "active" as const,
  };

  const account = await prisma.$transaction(async (tx) => {
    const saved = existing
      ? await tx.lockAccount.update({
          where: { id: existing.id },
          data: tokenData,
        })
      : await tx.lockAccount.create({
          data: {
            ...tokenData,
            organizationId: actor.organizationId,
            providerId: provider.id,
          },
        });
    await audit(
      tx,
      actor,
      "smart_lock.account.connected",
      "LockAccount",
      saved.id,
      `Menghubungkan akun TTLock ${accountName}`,
    );
    return saved;
  });
  return {
    id: account.id,
    accountName: account.accountName,
    externalUserId: account.externalUserId,
  };
}

async function getValidAccessToken(actor: SmartLockActor, accountId: string) {
  const account = await prisma.lockAccount.findFirst({
    where: {
      id: accountId,
      organizationId: actor.organizationId,
      provider: { code: "TTLOCK" },
      status: "active",
    },
  });
  if (!account)
    throw new SmartLockDomainError(
      "Akun TTLock tidak ditemukan atau tidak aktif.",
      404,
    );
  if (!account.accessTokenEncrypted || !account.refreshTokenEncrypted) {
    throw new SmartLockDomainError(
      "Token TTLock belum tersedia. Hubungkan ulang akun.",
      409,
    );
  }
  if (
    account.tokenExpiresAt &&
    account.tokenExpiresAt.getTime() > Date.now() + 5 * 60_000
  ) {
    return {
      account,
      accessToken: decryptSecret(account.accessTokenEncrypted),
    };
  }

  try {
    const refreshed = await refreshTTLockToken(
      decryptSecret(account.refreshTokenEncrypted),
    );
    const updated = await prisma.lockAccount.update({
      where: { id: account.id },
      data: {
        accessTokenEncrypted: encryptSecret(refreshed.access_token),
        refreshTokenEncrypted: encryptSecret(refreshed.refresh_token),
        tokenExpiresAt: new Date(Date.now() + refreshed.expires_in * 1000),
      },
    });
    return { account: updated, accessToken: refreshed.access_token };
  } catch (error) {
    throw new SmartLockDomainError(
      error instanceof Error
        ? error.message
        : "Gagal memperbarui token TTLock.",
      502,
    );
  }
}

async function getAllPages<T>(
  path: string,
  accessToken: string,
  pageSize: number,
  extra: Record<string, string | number> = {},
): Promise<T[]> {
  const result: T[] = [];
  for (let pageNo = 1; pageNo <= 100; pageNo += 1) {
    const page = await ttlockGet<TTLockPage<T>>(path, accessToken, {
      pageNo,
      pageSize,
      ...extra,
    });
    const rows = Array.isArray(page.list) ? page.list : [];
    result.push(...rows);
    if (
      rows.length === 0 ||
      (page.pages != null && pageNo >= page.pages) ||
      rows.length < pageSize
    )
      break;
  }
  return result;
}

export async function syncTTLockAccount(
  actor: SmartLockActor,
  accountId: string,
) {
  const { account, accessToken } = await getValidAccessToken(actor, accountId);
  let locks: TTLockLock[];
  let gateways: TTLockGateway[];
  try {
    [locks, gateways] = await Promise.all([
      getAllPages<TTLockLock>("/v3/lock/list", accessToken, 200),
      getAllPages<TTLockGateway>("/v3/gateway/list", accessToken, 200, {
        orderBy: 0,
      }),
    ]);
  } catch (error) {
    throw new SmartLockDomainError(
      error instanceof Error ? error.message : "Sinkronisasi TTLock gagal.",
      502,
    );
  }

  // Fetch cloud data before opening the database transaction. TTLock gateway calls can take
  // several seconds and must not hold an interactive Prisma transaction open.
  const gatewayDeviceLists = new Map<string, TTLockGatewayDevice[]>();
  const successfullySyncedGateways = new Set<string>();
  for (const gateway of gateways) {
    try {
      const response = await ttlockGet<{ list?: TTLockGatewayDevice[] }>(
        "/v3/gateway/listDevice",
        accessToken,
        { gatewayId: gateway.gatewayId },
      );
      gatewayDeviceLists.set(
        String(gateway.gatewayId),
        Array.isArray(response.list) ? response.list : [],
      );
      successfullySyncedGateways.add(String(gateway.gatewayId));
    } catch {
      gatewayDeviceLists.set(String(gateway.gatewayId), []);
    }
  }

  const lockIds = new Map<string, string>();
  await prisma.$transaction(async (tx) => {
    for (const lock of locks) {
      const externalLockId = String(lock.lockId);
      const row = await tx.lockDevice.upsert({
        where: {
          accountId_externalLockId: { accountId: account.id, externalLockId },
        },
        create: {
          accountId: account.id,
          externalLockId,
          lockName:
            lock.lockAlias?.trim() ||
            lock.lockName?.trim() ||
            `Lock ${externalLockId}`,
          batteryLevel:
            typeof lock.electricQuantity === "number"
              ? lock.electricQuantity
              : null,
          onlineStatus: "unknown",
        },
        update: {
          lockName:
            lock.lockAlias?.trim() ||
            lock.lockName?.trim() ||
            `Lock ${externalLockId}`,
          batteryLevel:
            typeof lock.electricQuantity === "number"
              ? lock.electricQuantity
              : null,
        },
        select: { id: true },
      });
      lockIds.set(externalLockId, row.id);
    }

    for (const gateway of gateways) {
      const externalGatewayId = String(gateway.gatewayId);
      const savedGateway = await tx.lockGateway.upsert({
        where: {
          accountId_externalGatewayId: {
            accountId: account.id,
            externalGatewayId,
          },
        },
        create: {
          accountId: account.id,
          externalGatewayId,
          gatewayName: gateway.gatewayName ?? null,
          gatewayMac: gateway.gatewayMac ?? null,
          gatewayVersion:
            gateway.gatewayVersion == null
              ? null
              : String(gateway.gatewayVersion),
          onlineStatus:
            gateway.isOnline === 1
              ? "online"
              : gateway.isOnline === 0
                ? "offline"
                : "unknown",
          lastSyncedAt: new Date(),
        },
        update: {
          gatewayName: gateway.gatewayName ?? null,
          gatewayMac: gateway.gatewayMac ?? null,
          gatewayVersion:
            gateway.gatewayVersion == null
              ? null
              : String(gateway.gatewayVersion),
          onlineStatus:
            gateway.isOnline === 1
              ? "online"
              : gateway.isOnline === 0
                ? "offline"
                : "unknown",
          lastSyncedAt: new Date(),
        },
        select: { id: true },
      });

      if (successfullySyncedGateways.has(externalGatewayId)) {
        await tx.lockDeviceGateway.updateMany({
          where: { gatewayId: savedGateway.id },
          data: { isConnected: false },
        });
      }

      for (const linkedDevice of gatewayDeviceLists.get(externalGatewayId) ??
        []) {
        if (linkedDevice.deviceType !== 0) continue;
        const lockDeviceId = lockIds.get(String(linkedDevice.deviceId));
        if (!lockDeviceId) continue;
        await tx.lockDeviceGateway.upsert({
          where: {
            lockDeviceId_gatewayId: {
              lockDeviceId,
              gatewayId: savedGateway.id,
            },
          },
          create: {
            lockDeviceId,
            gatewayId: savedGateway.id,
            rssi:
              typeof linkedDevice.rssi === "number" ? linkedDevice.rssi : null,
            isConnected: true,
            lastSeenAt: linkedDevice.updateDate
              ? new Date(linkedDevice.updateDate)
              : null,
            lastSyncedAt: new Date(),
          },
          update: {
            rssi:
              typeof linkedDevice.rssi === "number" ? linkedDevice.rssi : null,
            isConnected: true,
            lastSeenAt: linkedDevice.updateDate
              ? new Date(linkedDevice.updateDate)
              : null,
            lastSyncedAt: new Date(),
          },
        });
      }
    }

    for (const [externalLockId, lockDeviceId] of lockIds) {
      await tx.lockSyncLog.create({
        data: {
          lockDeviceId,
          syncType: "account_sync",
          status: "success",
          message: "Sinkronisasi perangkat dan gateway TTLock berhasil.",
          providerCode: "TTLOCK",
          itemCount: locks.length,
          finishedAt: new Date(),
          responseData: { externalLockId } as Prisma.InputJsonValue,
        },
      });
    }
    await audit(
      tx,
      actor,
      "smart_lock.account.synced",
      "LockAccount",
      account.id,
      `Sinkronisasi akun TTLock selesai: ${locks.length} lock dan ${gateways.length} gateway`,
    );
  });

  return { lockCount: locks.length, gatewayCount: gateways.length };
}

export async function assignLockToRoom(
  actor: SmartLockActor,
  lockDeviceId: string,
  roomId: string,
) {
  const [device, room] = await Promise.all([
    prisma.lockDevice.findFirst({
      where: {
        id: lockDeviceId,
        account: { organizationId: actor.organizationId },
      },
      select: { id: true, lockName: true },
    }),
    prisma.room.findFirst({
      where: {
        id: roomId,
        floor: {
          building: { property: { organizationId: actor.organizationId } },
        },
      },
      select: { id: true, code: true },
    }),
  ]);
  if (!device)
    throw new SmartLockDomainError(
      "Perangkat tidak ditemukan pada organisasi aktif.",
      404,
    );
  if (!room)
    throw new SmartLockDomainError(
      "Kamar tidak ditemukan pada organisasi aktif.",
      404,
    );

  const conflicting = await prisma.lockDeviceRoom.findFirst({
    where: { lockDeviceId, isActive: true, NOT: { roomId } },
    select: { room: { select: { code: true } } },
  });
  if (conflicting) {
    throw new SmartLockDomainError(
      `Perangkat sudah terhubung ke kamar ${conflicting.room.code}. Lepaskan pengaitan lama terlebih dahulu.`,
      409,
    );
  }

  await prisma.$transaction(async (tx) => {
    const current = await tx.lockDeviceRoom.findFirst({
      where: { lockDeviceId, roomId, deviceRole: "main_door" },
      select: { id: true },
    });
    if (current) {
      await tx.lockDeviceRoom.update({
        where: { id: current.id },
        data: { isActive: true, unassignedAt: null },
      });
    } else {
      await tx.lockDeviceRoom.create({
        data: { lockDeviceId, roomId, deviceRole: "main_door" },
      });
    }
    await audit(
      tx,
      actor,
      "smart_lock.device.assigned",
      "LockDevice",
      lockDeviceId,
      `Menghubungkan perangkat ${device.lockName} ke kamar ${room.code}`,
    );
  });
}

export async function unassignLockFromRoom(
  actor: SmartLockActor,
  assignmentId: string,
) {
  const assignment = await prisma.lockDeviceRoom.findFirst({
    where: {
      id: assignmentId,
      lockDevice: { account: { organizationId: actor.organizationId } },
    },
    include: {
      lockDevice: { select: { lockName: true } },
      room: { select: { code: true } },
    },
  });
  if (!assignment)
    throw new SmartLockDomainError("Pengaitan perangkat tidak ditemukan.", 404);
  await prisma.$transaction(async (tx) => {
    await tx.lockDeviceRoom.update({
      where: { id: assignment.id },
      data: { isActive: false, unassignedAt: new Date() },
    });
    await audit(
      tx,
      actor,
      "smart_lock.device.unassigned",
      "LockDevice",
      assignment.lockDeviceId,
      `Melepaskan perangkat ${assignment.lockDevice.lockName} dari kamar ${assignment.room.code}`,
    );
  });
}

function parseDateTimeInZone(value: string, timeZone: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match)
    throw new SmartLockDomainError(
      "Format tanggal dan waktu akses tidak valid.",
    );
  const [, year, month, day, hour, minute] = match;
  const naiveUtc = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
  );
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(naiveUtc));
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  const representedUtc = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour),
    Number(values.minute),
  );
  return new Date(naiveUtc - (representedUtc - naiveUtc));
}

async function getOnlineGatewayIds(
  lockDeviceId: string,
  organizationId: string,
) {
  const device = await prisma.lockDevice.findFirst({
    where: { id: lockDeviceId, account: { organizationId } },
    include: {
      account: { select: { id: true } },
      gatewayLinks: {
        where: { isConnected: true, gateway: { onlineStatus: "online" } },
        select: { gatewayId: true },
      },
    },
  });
  if (!device)
    throw new SmartLockDomainError(
      "Perangkat tidak ditemukan pada organisasi aktif.",
      404,
    );
  const gatewayIds = [
    ...new Set(device.gatewayLinks.map((link) => link.gatewayId)),
  ].sort();
  if (gatewayIds.length === 0) {
    throw new SmartLockDomainError(
      "Lock belum terhubung ke gateway online. Sinkronkan gateway G2 dan periksa koneksi Bluetooth lock terlebih dahulu.",
      409,
    );
  }
  return { accountId: device.account.id, gatewayIds };
}

async function lockGateways(
  tx: Prisma.TransactionClient,
  gatewayIds: string[],
) {
  for (const gatewayId of gatewayIds) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${gatewayId}))::text AS locked`;
  }
}

export async function issueResidentPin(
  actor: SmartLockActor,
  input: {
    lockDeviceId: string;
    rentalResidentId: string;
    credentialName?: string;
    validFrom: string;
    validUntil: string;
  },
) {
  const rentalResident = await prisma.rentalResident.findFirst({
    where: {
      id: input.rentalResidentId,
      status: "active",
      leftAt: null,
      resident: { status: "active", organizationId: actor.organizationId },
      rental: { organizationId: actor.organizationId, status: "active" },
    },
    include: {
      resident: { select: { fullName: true } },
      rental: {
        select: {
          id: true,
          rentalCode: true,
          roomId: true,
          startDate: true,
          endDate: true,
          property: { select: { settings: { select: { timezone: true } } } },
        },
      },
    },
  });
  if (!rentalResident)
    throw new SmartLockDomainError(
      "Penghuni tidak terdaftar pada sewa aktif.",
      404,
    );

  const roomAssignment = await prisma.lockDeviceRoom.findFirst({
    where: {
      lockDeviceId: input.lockDeviceId,
      roomId: rentalResident.rental.roomId,
      isActive: true,
    },
    select: { id: true },
  });
  if (!roomAssignment) {
    throw new SmartLockDomainError(
      "Lock belum dipetakan ke kamar yang tercantum pada sewa penghuni.",
      409,
    );
  }

  const { accountId, gatewayIds } = await getOnlineGatewayIds(
    input.lockDeviceId,
    actor.organizationId,
  );
  const timezone =
    rentalResident.rental.property.settings?.timezone || "Asia/Jakarta";
  const startDay = input.validFrom.slice(0, 10);
  const endDay = input.validUntil.slice(0, 10);
  const rentalStartDay = rentalResident.rental.startDate
    .toISOString()
    .slice(0, 10);
  const rentalEndDay = rentalResident.rental.endDate
    ?.toISOString()
    .slice(0, 10);
  if (startDay < rentalStartDay || (rentalEndDay && endDay > rentalEndDay)) {
    throw new SmartLockDomainError(
      "Masa berlaku PIN harus berada di dalam periode sewa penghuni.",
    );
  }
  const validFrom = parseDateTimeInZone(input.validFrom, timezone);
  const validUntil = parseDateTimeInZone(input.validUntil, timezone);
  if (
    !Number.isFinite(validFrom.getTime()) ||
    !Number.isFinite(validUntil.getTime()) ||
    validUntil <= validFrom
  ) {
    throw new SmartLockDomainError(
      "Waktu akhir PIN harus lebih besar dari waktu mulai.",
    );
  }
  if (validUntil <= new Date()) {
    throw new SmartLockDomainError(
      "PIN harus memiliki waktu berakhir di masa mendatang.",
    );
  }

  const existing = await prisma.accessGrant.findFirst({
    where: {
      rentalResidentId: rentalResident.id,
      lockDeviceId: input.lockDeviceId,
      status: "active",
    },
    select: { id: true },
  });
  if (existing)
    throw new SmartLockDomainError(
      "Penghuni sudah memiliki akses aktif ke perangkat ini. Cabut akses lama sebelum membuat PIN baru.",
      409,
    );

  const { accessToken } = await getValidAccessToken(actor, accountId);
  const pin = String(randomInt(100000, 1_000_000));
  const credentialName =
    input.credentialName?.trim() ||
    `${rentalResident.resident.fullName} · ${rentalResident.rental.rentalCode}`;
  const commandIdempotencyKey = randomUUID();
  let remotePinCreated = false;

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "rentals" WHERE "id" = ${rentalResident.rental.id}::uuid FOR UPDATE`;
        const currentRentalResident = await tx.rentalResident.findFirst({
          where: {
            id: rentalResident.id,
            status: "active",
            leftAt: null,
            rental: { organizationId: actor.organizationId, status: "active" },
          },
          select: { id: true },
        });
        if (!currentRentalResident) {
          throw new SmartLockDomainError(
            "Kontrak atau keanggotaan penghuni sudah berubah. Muat ulang sebelum menerbitkan PIN.",
            409,
          );
        }
        await lockGateways(tx, gatewayIds);
        const grant = await tx.accessGrant.create({
          data: {
            rentalId: rentalResident.rental.id,
            rentalResidentId: rentalResident.id,
            residentId: rentalResident.residentId,
            lockDeviceId: input.lockDeviceId,
            validFrom,
            validUntil,
            status: "pending",
          },
        });
        const command = await tx.lockCommand.create({
          data: {
            lockDeviceId: input.lockDeviceId,
            accessGrantId: grant.id,
            commandType: "create_pin",
            idempotencyKey: commandIdempotencyKey,
            status: "processing",
            startedAt: new Date(),
            payload: {
              keyboardPwdName: credentialName,
              keyboardPwdType: 3,
              addType: 2,
              validFrom: validFrom.toISOString(),
              validUntil: validUntil.toISOString(),
            },
          },
        });

        let response: { keyboardPwdId?: number | string };
        try {
          response = await ttlockPost<{ keyboardPwdId?: number | string }>(
            "/v3/keyboardPwd/add",
            accessToken,
            {
              lockId: (
                await tx.lockDevice.findUniqueOrThrow({
                  where: { id: input.lockDeviceId },
                  select: { externalLockId: true },
                })
              ).externalLockId,
              keyboardPwd: pin,
              keyboardPwdName: credentialName,
              keyboardPwdType: 3,
              startDate: validFrom.getTime(),
              endDate: validUntil.getTime(),
              addType: 2,
            },
          );
          remotePinCreated = true;
          if (response.keyboardPwdId == null)
            throw new Error("TTLock tidak mengembalikan ID PIN.");
        } catch (error) {
          await tx.lockCommand.update({
            where: { id: command.id },
            data: {
              status: "failed",
              executedAt: new Date(),
              errorMessage:
                error instanceof Error
                  ? error.message
                  : "TTLock command failed",
            },
          });
          await audit(
            tx,
            actor,
            "smart_lock.pin.create_failed",
            "AccessGrant",
            grant.id,
            `Gagal membuat PIN akses untuk ${rentalResident.resident.fullName}`,
          );
          return {
            error:
              error instanceof Error
                ? error.message
                : "Gagal membuat PIN di TTLock.",
          };
        }

        const credential = await tx.lockCredential.create({
          data: {
            accessGrantId: grant.id,
            lockDeviceId: input.lockDeviceId,
            credentialType: "pin",
            externalCredentialId: String(response.keyboardPwdId),
            credentialName,
            validFrom,
            validUntil,
            status: "active",
            lastSyncedAt: new Date(),
            metadata: {
              encryptedPin: encryptSecret(pin),
              storage: "aes-256-gcm",
            },
          },
        });
        await tx.accessGrant.update({
          where: { id: grant.id },
          data: { status: "active" },
        });
        await tx.lockCommand.update({
          where: { id: command.id },
          data: {
            status: "success",
            executedAt: new Date(),
            confirmedAt: new Date(),
            response: { keyboardPwdId: String(response.keyboardPwdId) },
          },
        });
        await audit(
          tx,
          actor,
          "smart_lock.pin.created",
          "LockCredential",
          credential.id,
          `Membuat PIN akses untuk ${rentalResident.resident.fullName} pada sewa ${rentalResident.rental.rentalCode}`,
        );
        return { credentialId: credential.id, accessGrantId: grant.id };
      },
      { maxWait: 5_000, timeout: 45_000 },
    );

    if ("error" in result) throw new SmartLockDomainError(JSON.stringify(result.error), 502);
    return { ...result, pin, validFrom, validUntil };
  } catch (error) {
    if (remotePinCreated) {
      try {
        const device = await prisma.lockDevice.findUnique({
          where: { id: input.lockDeviceId },
          select: { externalLockId: true },
        });
        if (device)
          await ttlockPost("/v3/keyboardPwd/deleteByCode", accessToken, {
            lockId: device.externalLockId,
            keyboardPwd: pin,
            deleteType: 2,
          });
      } catch {
        // Keep the original failure; a manual TTLock audit may be needed if compensation also fails.
      }
    }
    if (error instanceof SmartLockDomainError) throw error;
    throw new SmartLockDomainError(
      error instanceof Error ? error.message : "Gagal menerbitkan PIN.",
      502,
    );
  }
}

export async function revokeLockCredential(
  actor: SmartLockActor,
  credentialId: string,
) {
  const credential = await prisma.lockCredential.findFirst({
    where: {
      id: credentialId,
      lockDevice: { account: { organizationId: actor.organizationId } },
    },
    include: {
      accessGrant: true,
      lockDevice: {
        select: { id: true, externalLockId: true, accountId: true },
      },
    },
  });
  if (!credential)
    throw new SmartLockDomainError("Credential tidak ditemukan.", 404);
  if (credential.status !== "active" || credential.credentialType !== "pin") {
    throw new SmartLockDomainError(
      "Hanya PIN yang masih aktif yang dapat dicabut.",
      409,
    );
  }
  const metadata =
    credential.metadata &&
    typeof credential.metadata === "object" &&
    !Array.isArray(credential.metadata)
      ? (credential.metadata as { encryptedPin?: string })
      : {};
  if (!metadata.encryptedPin)
    throw new SmartLockDomainError(
      "Data PIN terenkripsi tidak ditemukan. Cabut PIN melalui aplikasi TTLock.",
      409,
    );

  const { gatewayIds } = await getOnlineGatewayIds(
    credential.lockDeviceId,
    actor.organizationId,
  );
  const { accessToken } = await getValidAccessToken(
    actor,
    credential.lockDevice.accountId,
  );
  const pin = decryptSecret(metadata.encryptedPin);
  const commandKey = randomUUID();

  const result = await prisma.$transaction(
    async (tx) => {
      await lockGateways(tx, gatewayIds);
      const command = await tx.lockCommand.create({
        data: {
          lockDeviceId: credential.lockDeviceId,
          accessGrantId: credential.accessGrantId,
          commandType: "delete_pin",
          idempotencyKey: commandKey,
          status: "processing",
          startedAt: new Date(),
          payload: { credentialId: credential.id, deleteType: 2 },
        },
      });
      try {
        await ttlockPost("/v3/keyboardPwd/deleteByCode", accessToken, {
          lockId: credential.lockDevice.externalLockId,
          keyboardPwd: pin,
          deleteType: 2,
        });
        await tx.lockCredential.update({
          where: { id: credential.id },
          data: {
            status: "revoked",
            lastSyncedAt: new Date(),
            metadata: { revokedAt: new Date().toISOString() },
          },
        });
        await tx.accessGrant.update({
          where: { id: credential.accessGrantId },
          data: { status: "revoked", revokedAt: new Date() },
        });
        await tx.lockCommand.update({
          where: { id: command.id },
          data: {
            status: "success",
            executedAt: new Date(),
            confirmedAt: new Date(),
          },
        });
        await audit(
          tx,
          actor,
          "smart_lock.pin.revoked",
          "LockCredential",
          credential.id,
          `Mencabut PIN akses ${credential.credentialName ?? credential.id}`,
        );
        return { ok: true as const };
      } catch (error) {
        await tx.lockCommand.update({
          where: { id: command.id },
          data: {
            status: "failed",
            executedAt: new Date(),
            errorMessage:
              error instanceof Error ? error.message : "TTLock command failed",
          },
        });
        return {
          ok: false as const,
          error:
            error instanceof Error
              ? error.message
              : "Gagal mencabut PIN di TTLock.",
        };
      }
    },
    { maxWait: 5_000, timeout: 45_000 },
  );

  if (!result.ok) throw new SmartLockDomainError(result.error, 502);
}
