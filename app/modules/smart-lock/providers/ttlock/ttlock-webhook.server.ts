import { createHash, timingSafeEqual } from "node:crypto";
import { Prisma } from "../../../../generated/prisma/client";
import { prisma } from "../../../../lib/db.server";

type TTLockRecord = {
  recordType?: number | string;
  success?: number | string;
  username?: string;
  keyboardPwd?: string;
  lockDate?: number | string;
  serverDate?: number | string;
  [key: string]: unknown;
};

function digest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function verifyCallbackSecret(request: Request) {
  const expected = process.env.TTLOCK_WEBHOOK_SECRET;
  if (!expected) return false;
  const received = new URL(request.url).searchParams.get("secret") ?? "";
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function receiveTTLockLockRecord(request: Request): Promise<Response> {
  if (request.method !== "POST") return new Response("method not allowed", { status: 405 });
  if (!verifyCallbackSecret(request)) return new Response("unauthorized", { status: 401 });

  const form = await request.formData();
  const notifyType = String(form.get("notifyType") ?? "");
  const externalLockId = String(form.get("lockId") ?? "").trim();
  const lockMac = String(form.get("lockMac") ?? "").trim();
  const recordsRaw = String(form.get("records") ?? "[]");

  if (notifyType !== "1" || !externalLockId) {
    return new Response("success", { status: 200, headers: { "Content-Type": "text/plain" } });
  }

  let records: TTLockRecord[];
  try {
    const parsed: unknown = JSON.parse(recordsRaw);
    if (!Array.isArray(parsed)) throw new Error("records must be an array");
    records = parsed as TTLockRecord[];
  } catch {
    return new Response("invalid records", { status: 400 });
  }

  const device = await prisma.lockDevice.findFirst({
    where: { externalLockId, account: { provider: { code: "TTLOCK" } } },
    select: { id: true, accountId: true },
  });

  // TTLock retries callbacks when the receiver does not return success. Unknown locks are acknowledged
  // so a removed device does not cause an endless callback retry loop.
  if (!device) {
    return new Response("success", { status: 200, headers: { "Content-Type": "text/plain" } });
  }

  const safeRecords = records.map((record) => {
    const { keyboardPwd: _secret, ...safe } = record;
    return safe;
  });
  const safePayload = {
    notifyType,
    lockId: externalLockId,
    lockMac: lockMac || null,
    records: safeRecords,
  };
  const externalEventId = digest(safePayload);

  await prisma.$transaction(async (tx) => {
    const webhook = await tx.lockWebhook.upsert({
      where: {
        accountId_externalEventId: {
          accountId: device.accountId,
          externalEventId,
        },
      },
      create: {
        accountId: device.accountId,
        provider: "ttlock",
        externalEventId,
        eventType: "lock_record",
        status: "processing",
        payload: safePayload as Prisma.InputJsonValue,
        signatureValid: null,
        attemptCount: 1,
      },
      update: { attemptCount: { increment: 1 } },
      select: { id: true, status: true },
    });

    if (webhook.status === "processed") return;

    for (const record of records) {
      const stableRecord = {
        recordType: record.recordType ?? null,
        success: record.success ?? null,
        username: record.username ?? null,
        lockDate: record.lockDate ?? null,
        serverDate: record.serverDate ?? null,
        electricQuantity: record.electricQuantity ?? null,
      };
      const externalRecordId = digest(stableRecord);
      const eventTime = Number(record.lockDate ?? record.serverDate ?? Date.now());
      const success = Number(record.success);
      await tx.lockEvent.upsert({
        where: {
          lockDeviceId_externalRecordId: {
            lockDeviceId: device.id,
            externalRecordId,
          },
        },
        create: {
          lockDeviceId: device.id,
          externalEventId,
          externalRecordId,
          eventType: String(record.recordType ?? "unknown"),
          eventAt: new Date(Number.isFinite(eventTime) ? eventTime : Date.now()),
          isAuthorized: success === 1 ? true : success === 0 ? false : null,
          rawData: stableRecord as Prisma.InputJsonValue,
        },
        update: {},
      });
      const battery = Number(record.electricQuantity);
      if (Number.isInteger(battery) && battery >= 0 && battery <= 100) {
        await tx.lockDevice.update({ where: { id: device.id }, data: { batteryLevel: battery } });
      }
    }

    await tx.lockWebhook.update({
      where: { id: webhook.id },
      data: { status: "processed", processedAt: new Date(), errorMessage: null },
    });
  });

  return new Response("success", { status: 200, headers: { "Content-Type": "text/plain" } });
}
