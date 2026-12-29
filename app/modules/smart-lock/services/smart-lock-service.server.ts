import { createHash } from "node:crypto";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/db.server";
import { decryptSecret, encryptSecret } from "../security/token-crypto.server";
import {
  isTTLockConfigured,
  refreshTTLockToken,
  requestTTLockToken,
  ttlockGet,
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
  constructor(message: string, public status = 400) {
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
  const [accounts, devices, gateways, rooms, recentEvents, recentCommands] = await Promise.all([
    prisma.lockAccount.findMany({
      where: { organizationId: actor.organizationId, provider: { code: "TTLOCK" } },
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
                floor: { select: { name: true, floorNumber: true, building: { select: { name: true, property: { select: { name: true } } } } } },
              },
            },
          },
        },
        gatewayLinks: {
          where: { isConnected: true },
          include: { gateway: { select: { gatewayName: true, gatewayMac: true, onlineStatus: true } } },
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
      where: { floor: { building: { property: { organizationId: actor.organizationId } } } },
      select: {
        id: true, code: true, name: true,
        floor: { select: { name: true, floorNumber: true, building: { select: { name: true, property: { select: { name: true } } } } } },
      },
      orderBy: [{ floor: { building: { property: { name: "asc" } } } }, { code: "asc" }],
    }),
    prisma.lockEvent.findMany({
      where: { lockDevice: { account: { organizationId: actor.organizationId } } },
      include: { lockDevice: { select: { lockName: true, externalLockId: true } } },
      orderBy: { eventAt: "desc" },
      take: 12,
    }),
    prisma.lockCommand.findMany({
      where: { lockDevice: { account: { organizationId: actor.organizationId } } },
      include: { lockDevice: { select: { lockName: true } } },
      orderBy: { requestedAt: "desc" },
      take: 8,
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
        floorName: assignment.room.floor.name || `Lantai ${assignment.room.floor.floorNumber}`,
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
    statistics: {
      accounts: accounts.length,
      devices: devices.length,
      onlineDevices: devices.filter((device) => device.onlineStatus === "online").length,
      gateways: gateways.length,
      onlineGateways: gateways.filter((gateway) => gateway.onlineStatus === "online").length,
      assignedDevices: devices.filter((device) => device.roomAssignments.length > 0).length,
      unassignedDevices: devices.filter((device) => device.roomAssignments.length === 0).length,
    },
  };
}

export async function connectTTLockAccount(actor: SmartLockActor, raw: {
  accountName: string;
  username: string;
  password: string;
}) {
  if (!isTTLockConfigured()) {
    throw new SmartLockDomainError("Konfigurasi TTLock server belum lengkap. Periksa environment variables.", 503);
  }
  const accountName = raw.accountName.trim();
  const username = raw.username.trim();
  if (!accountName || !username || !raw.password) {
    throw new SmartLockDomainError("Nama akun, username TTLock, dan password wajib diisi.");
  }

  let token;
  try {
    token = await requestTTLockToken(username, raw.password);
  } catch (error) {
    throw new SmartLockDomainError(error instanceof Error ? error.message : "Autentikasi TTLock gagal.", 400);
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
      ? await tx.lockAccount.update({ where: { id: existing.id }, data: tokenData })
      : await tx.lockAccount.create({
          data: { ...tokenData, organizationId: actor.organizationId, providerId: provider.id },
        });
    await audit(tx, actor, "smart_lock.account.connected", "LockAccount", saved.id, `Menghubungkan akun TTLock ${accountName}`);
    return saved;
  });
  return { id: account.id, accountName: account.accountName, externalUserId: account.externalUserId };
}

async function getValidAccessToken(actor: SmartLockActor, accountId: string) {
  const account = await prisma.lockAccount.findFirst({
    where: { id: accountId, organizationId: actor.organizationId, provider: { code: "TTLOCK" }, status: "active" },
  });
  if (!account) throw new SmartLockDomainError("Akun TTLock tidak ditemukan atau tidak aktif.", 404);
  if (!account.accessTokenEncrypted || !account.refreshTokenEncrypted) {
    throw new SmartLockDomainError("Token TTLock belum tersedia. Hubungkan ulang akun.", 409);
  }
  if (account.tokenExpiresAt && account.tokenExpiresAt.getTime() > Date.now() + 5 * 60_000) {
    return { account, accessToken: decryptSecret(account.accessTokenEncrypted) };
  }

  try {
    const refreshed = await refreshTTLockToken(decryptSecret(account.refreshTokenEncrypted));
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
    throw new SmartLockDomainError(error instanceof Error ? error.message : "Gagal memperbarui token TTLock.", 502);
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
      pageNo, pageSize, ...extra,
    });
    const rows = Array.isArray(page.list) ? page.list : [];
    result.push(...rows);
    if (rows.length === 0 || (page.pages != null && pageNo >= page.pages) || rows.length < pageSize) break;
  }
  return result;
}

export async function syncTTLockAccount(actor: SmartLockActor, accountId: string) {
  const { account, accessToken } = await getValidAccessToken(actor, accountId);
  let locks: TTLockLock[];
  let gateways: TTLockGateway[];
  try {
    [locks, gateways] = await Promise.all([
      getAllPages<TTLockLock>("/v3/lock/list", accessToken, 200),
      getAllPages<TTLockGateway>("/v3/gateway/list", accessToken, 200, { orderBy: 0 }),
    ]);
  } catch (error) {
    throw new SmartLockDomainError(error instanceof Error ? error.message : "Sinkronisasi TTLock gagal.", 502);
  }

  // Fetch cloud data before opening the database transaction. TTLock gateway calls can take
  // several seconds and must not hold an interactive Prisma transaction open.
  const gatewayDeviceLists = new Map<string, TTLockGatewayDevice[]>();
  for (const gateway of gateways) {
    try {
      const response = await ttlockGet<{ list?: TTLockGatewayDevice[] }>(
        "/v3/gateway/listDevice", accessToken, { gatewayId: gateway.gatewayId },
      );
      gatewayDeviceLists.set(
        String(gateway.gatewayId),
        Array.isArray(response.list) ? response.list : [],
      );
    } catch {
      gatewayDeviceLists.set(String(gateway.gatewayId), []);
    }
  }

  const lockIds = new Map<string, string>();
  await prisma.$transaction(async (tx) => {
    for (const lock of locks) {
      const externalLockId = String(lock.lockId);
      const row = await tx.lockDevice.upsert({
        where: { accountId_externalLockId: { accountId: account.id, externalLockId } },
        create: {
          accountId: account.id,
          externalLockId,
          lockName: lock.lockAlias?.trim() || lock.lockName?.trim() || `Lock ${externalLockId}`,
          batteryLevel: typeof lock.electricQuantity === "number" ? lock.electricQuantity : null,
          onlineStatus: "unknown",
        },
        update: {
          lockName: lock.lockAlias?.trim() || lock.lockName?.trim() || `Lock ${externalLockId}`,
          batteryLevel: typeof lock.electricQuantity === "number" ? lock.electricQuantity : null,
        },
        select: { id: true },
      });
      lockIds.set(externalLockId, row.id);
    }

    for (const gateway of gateways) {
      const externalGatewayId = String(gateway.gatewayId);
      const savedGateway = await tx.lockGateway.upsert({
        where: { accountId_externalGatewayId: { accountId: account.id, externalGatewayId } },
        create: {
          accountId: account.id,
          externalGatewayId,
          gatewayName: gateway.gatewayName ?? null,
          gatewayMac: gateway.gatewayMac ?? null,
          gatewayVersion: gateway.gatewayVersion == null ? null : String(gateway.gatewayVersion),
          onlineStatus: gateway.isOnline === 1 ? "online" : gateway.isOnline === 0 ? "offline" : "unknown",
          lastSyncedAt: new Date(),
        },
        update: {
          gatewayName: gateway.gatewayName ?? null,
          gatewayMac: gateway.gatewayMac ?? null,
          gatewayVersion: gateway.gatewayVersion == null ? null : String(gateway.gatewayVersion),
          onlineStatus: gateway.isOnline === 1 ? "online" : gateway.isOnline === 0 ? "offline" : "unknown",
          lastSyncedAt: new Date(),
        },
        select: { id: true },
      });

      for (const linkedDevice of gatewayDeviceLists.get(externalGatewayId) ?? []) {
        if (linkedDevice.deviceType !== 0) continue;
        const lockDeviceId = lockIds.get(String(linkedDevice.deviceId));
        if (!lockDeviceId) continue;
        await tx.lockDeviceGateway.upsert({
          where: { lockDeviceId_gatewayId: { lockDeviceId, gatewayId: savedGateway.id } },
          create: {
            lockDeviceId,
            gatewayId: savedGateway.id,
            rssi: typeof linkedDevice.rssi === "number" ? linkedDevice.rssi : null,
            isConnected: true,
            lastSeenAt: linkedDevice.updateDate ? new Date(linkedDevice.updateDate) : null,
            lastSyncedAt: new Date(),
          },
          update: {
            rssi: typeof linkedDevice.rssi === "number" ? linkedDevice.rssi : null,
            isConnected: true,
            lastSeenAt: linkedDevice.updateDate ? new Date(linkedDevice.updateDate) : null,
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
    await audit(tx, actor, "smart_lock.account.synced", "LockAccount", account.id,
      `Sinkronisasi akun TTLock selesai: ${locks.length} lock dan ${gateways.length} gateway`);
  });

  return { lockCount: locks.length, gatewayCount: gateways.length };
}

export async function assignLockToRoom(actor: SmartLockActor, lockDeviceId: string, roomId: string) {
  const [device, room] = await Promise.all([
    prisma.lockDevice.findFirst({
      where: { id: lockDeviceId, account: { organizationId: actor.organizationId } },
      select: { id: true, lockName: true },
    }),
    prisma.room.findFirst({
      where: { id: roomId, floor: { building: { property: { organizationId: actor.organizationId } } } },
      select: { id: true, code: true },
    }),
  ]);
  if (!device) throw new SmartLockDomainError("Perangkat tidak ditemukan pada organisasi aktif.", 404);
  if (!room) throw new SmartLockDomainError("Kamar tidak ditemukan pada organisasi aktif.", 404);

  const conflicting = await prisma.lockDeviceRoom.findFirst({
    where: { lockDeviceId, isActive: true, NOT: { roomId } },
    select: { room: { select: { code: true } } },
  });
  if (conflicting) {
    throw new SmartLockDomainError(`Perangkat sudah terhubung ke kamar ${conflicting.room.code}. Lepaskan pengaitan lama terlebih dahulu.`, 409);
  }

  await prisma.$transaction(async (tx) => {
    const current = await tx.lockDeviceRoom.findFirst({
      where: { lockDeviceId, roomId, deviceRole: "main_door" },
      select: { id: true },
    });
    if (current) {
      await tx.lockDeviceRoom.update({ where: { id: current.id }, data: { isActive: true, unassignedAt: null } });
    } else {
      await tx.lockDeviceRoom.create({ data: { lockDeviceId, roomId, deviceRole: "main_door" } });
    }
    await audit(tx, actor, "smart_lock.device.assigned", "LockDevice", lockDeviceId,
      `Menghubungkan perangkat ${device.lockName} ke kamar ${room.code}`);
  });
}

export async function unassignLockFromRoom(actor: SmartLockActor, assignmentId: string) {
  const assignment = await prisma.lockDeviceRoom.findFirst({
    where: {
      id: assignmentId,
      lockDevice: { account: { organizationId: actor.organizationId } },
    },
    include: { lockDevice: { select: { lockName: true } }, room: { select: { code: true } } },
  });
  if (!assignment) throw new SmartLockDomainError("Pengaitan perangkat tidak ditemukan.", 404);
  await prisma.$transaction(async (tx) => {
    await tx.lockDeviceRoom.update({
      where: { id: assignment.id },
      data: { isActive: false, unassignedAt: new Date() },
    });
    await audit(tx, actor, "smart_lock.device.unassigned", "LockDevice", assignment.lockDeviceId,
      `Melepaskan perangkat ${assignment.lockDevice.lockName} dari kamar ${assignment.room.code}`);
  });
}

export function createCredentialFingerprint(value: string) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}
