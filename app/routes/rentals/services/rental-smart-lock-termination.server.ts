import { prisma } from "../../../lib/db.server";
import {
  revokeLockCredential,
  SmartLockDomainError,
  type SmartLockActor,
} from "../../../modules/smart-lock/services/smart-lock-service.server";

/**
 * Revoke every known active PIN before rental termination.
 * Pending/unknown credentials are intentionally not guessed or silently cleared.
 */
export async function revokeActiveRentalSmartLockAccess(
  actor: SmartLockActor,
  rentalId: string,
) {
  const grants = await prisma.accessGrant.findMany({
    where: {
      rentalId,
      rental: { organizationId: actor.organizationId },
      status: { in: ["active", "pending"] },
    },
    include: {
      credentials: {
        where: { status: { in: ["active", "pending"] } },
        select: { id: true, status: true, credentialType: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  if (grants.some((grant) => grant.status === "pending")) {
    throw new SmartLockDomainError(
      "Ada proses penerbitan akses Smart Lock yang masih pending. Periksa status command di modul Smart Lock sebelum terminasi.",
      409,
    );
  }

  const activeCredentials = grants.flatMap((grant) =>
    grant.credentials.filter((credential) => credential.status === "active"),
  );
  const hasUnresolvedAccess = grants.some((grant) =>
    grant.credentials.some((credential) => credential.status === "pending") ||
    (grant.status === "active" &&
      !grant.credentials.some((credential) => credential.status === "active")),
  );

  if (hasUnresolvedAccess) {
    throw new SmartLockDomainError(
      "Ada akses Smart Lock yang statusnya belum dapat dipastikan atau tidak memiliki PIN aktif yang dapat dicabut. Selesaikan pemeriksaan manual di modul Smart Lock.",
      409,
    );
  }

  const unsupported = activeCredentials.find(
    (credential) => credential.credentialType !== "pin",
  );
  if (unsupported) {
    throw new SmartLockDomainError(
      "Ditemukan credential aktif yang belum didukung pencabutan otomatis. Cabut credential tersebut melalui prosedur provider sebelum terminasi.",
      409,
    );
  }

  let revokedCount = 0;
  for (const credential of activeCredentials) {
    await revokeLockCredential(actor, credential.id);
    revokedCount += 1;
  }

  const remaining = await prisma.accessGrant.count({
    where: {
      rentalId,
      rental: { organizationId: actor.organizationId },
      status: { in: ["active", "pending"] },
    },
  });
  if (remaining > 0) {
    throw new SmartLockDomainError(
      "Masih ada akses Smart Lock aktif atau pending setelah proses pencabutan. Kontrak tetap aktif; periksa modul Smart Lock.",
      409,
    );
  }

  return { revokedCount };
}
