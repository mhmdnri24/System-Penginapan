-- Smart Lock schema hardening for TTLock Cloud API and Gateway G2.
ALTER TYPE "LockCommandType" ADD VALUE IF NOT EXISTS 'lock';

CREATE TABLE "lock_gateways" (
  "id" UUID NOT NULL,
  "accountId" UUID NOT NULL,
  "externalGatewayId" TEXT NOT NULL,
  "gatewayName" TEXT,
  "gatewayMac" TEXT,
  "gatewayVersion" TEXT,
  "firmwareVersion" TEXT,
  "onlineStatus" "DeviceOnlineStatus" NOT NULL DEFAULT 'unknown',
  "lastSeenAt" TIMESTAMPTZ(6),
  "lastSyncedAt" TIMESTAMPTZ(6),
  "rawMetadata" JSONB,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "lock_gateways_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "lock_device_gateways" (
  "id" UUID NOT NULL,
  "lockDeviceId" UUID NOT NULL,
  "gatewayId" UUID NOT NULL,
  "rssi" INTEGER,
  "isConnected" BOOLEAN NOT NULL DEFAULT true,
  "lastSeenAt" TIMESTAMPTZ(6),
  "lastSyncedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "lock_device_gateways_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "lock_webhooks" (
  "id" UUID NOT NULL,
  "accountId" UUID NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'ttlock',
  "externalEventId" TEXT,
  "eventType" TEXT,
  "status" "WebhookStatus" NOT NULL DEFAULT 'received',
  "payload" JSONB NOT NULL,
  "signatureValid" BOOLEAN,
  "receivedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMPTZ(6),
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "errorMessage" TEXT,
  CONSTRAINT "lock_webhooks_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "lock_credentials"
  ADD COLUMN "lockDeviceId" UUID,
  ADD COLUMN "lastErrorCode" TEXT,
  ADD COLUMN "lastErrorMessage" TEXT,
  ADD COLUMN "metadata" JSONB;

UPDATE "lock_credentials" AS credential
SET "lockDeviceId" = grant_row."lockDeviceId"
FROM "access_grants" AS grant_row
WHERE credential."accessGrantId" = grant_row."id";

ALTER TABLE "lock_credentials"
  ALTER COLUMN "lockDeviceId" SET NOT NULL;

ALTER TABLE "lock_commands"
  ADD COLUMN "requestedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "maxRetries" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN "availableAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "startedAt" TIMESTAMPTZ(6),
  ADD COLUMN "nextRetryAt" TIMESTAMPTZ(6),
  ADD COLUMN "workerId" TEXT,
  ADD COLUMN "providerErrorCode" TEXT;

ALTER TABLE "lock_events"
  ADD COLUMN "externalEventId" TEXT,
  ADD COLUMN "externalRecordId" TEXT,
  ADD COLUMN "credentialType" "CredentialType",
  ADD COLUMN "direction" TEXT,
  ADD COLUMN "isAuthorized" BOOLEAN;

ALTER TABLE "lock_sync_logs"
  ADD COLUMN "providerCode" TEXT,
  ADD COLUMN "itemCount" INTEGER;

CREATE UNIQUE INDEX "lock_gateways_accountId_externalGatewayId_key"
  ON "lock_gateways"("accountId", "externalGatewayId");
CREATE INDEX "lock_gateways_accountId_onlineStatus_idx"
  ON "lock_gateways"("accountId", "onlineStatus");
CREATE INDEX "lock_gateways_gatewayMac_idx"
  ON "lock_gateways"("gatewayMac");

CREATE UNIQUE INDEX "lock_device_gateways_lockDeviceId_gatewayId_key"
  ON "lock_device_gateways"("lockDeviceId", "gatewayId");
CREATE INDEX "lock_device_gateways_gatewayId_isConnected_idx"
  ON "lock_device_gateways"("gatewayId", "isConnected");
CREATE INDEX "lock_device_gateways_lockDeviceId_isConnected_idx"
  ON "lock_device_gateways"("lockDeviceId", "isConnected");

CREATE UNIQUE INDEX "lock_webhooks_accountId_externalEventId_key"
  ON "lock_webhooks"("accountId", "externalEventId");
CREATE INDEX "lock_webhooks_status_receivedAt_idx"
  ON "lock_webhooks"("status", "receivedAt");
CREATE INDEX "lock_webhooks_accountId_receivedAt_idx"
  ON "lock_webhooks"("accountId", "receivedAt");

CREATE INDEX "lock_accounts_organizationId_status_idx"
  ON "lock_accounts"("organizationId", "status");
CREATE INDEX "lock_credentials_lockDeviceId_credentialType_status_idx"
  ON "lock_credentials"("lockDeviceId", "credentialType", "status");
CREATE INDEX "lock_credentials_lockDeviceId_externalCredentialId_idx"
  ON "lock_credentials"("lockDeviceId", "externalCredentialId");

CREATE UNIQUE INDEX "lock_events_lockDeviceId_externalRecordId_key"
  ON "lock_events"("lockDeviceId", "externalRecordId");
CREATE INDEX "lock_events_eventType_eventAt_idx"
  ON "lock_events"("eventType", "eventAt");

CREATE INDEX "lock_commands_status_availableAt_requestedAt_idx"
  ON "lock_commands"("status", "availableAt", "requestedAt");
CREATE INDEX "lock_commands_lockDeviceId_status_requestedAt_idx"
  ON "lock_commands"("lockDeviceId", "status", "requestedAt");
CREATE INDEX "lock_commands_providerRequestId_idx"
  ON "lock_commands"("providerRequestId");

ALTER TABLE "lock_gateways"
  ADD CONSTRAINT "lock_gateways_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "lock_accounts"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "lock_device_gateways"
  ADD CONSTRAINT "lock_device_gateways_lockDeviceId_fkey"
  FOREIGN KEY ("lockDeviceId") REFERENCES "lock_devices"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lock_device_gateways"
  ADD CONSTRAINT "lock_device_gateways_gatewayId_fkey"
  FOREIGN KEY ("gatewayId") REFERENCES "lock_gateways"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "lock_webhooks"
  ADD CONSTRAINT "lock_webhooks_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "lock_accounts"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "lock_credentials"
  ADD CONSTRAINT "lock_credentials_lockDeviceId_fkey"
  FOREIGN KEY ("lockDeviceId") REFERENCES "lock_devices"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
