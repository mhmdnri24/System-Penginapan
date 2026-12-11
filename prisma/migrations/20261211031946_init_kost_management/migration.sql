-- CreateEnum
CREATE TYPE "RecordStatus" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "RoomStatus" AS ENUM ('active', 'inactive', 'maintenance');

-- CreateEnum
CREATE TYPE "RentalStatus" AS ENUM ('draft', 'active', 'expired', 'terminated', 'cancelled');

-- CreateEnum
CREATE TYPE "ResidentStatus" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('draft', 'unpaid', 'partial', 'paid', 'overdue', 'cancelled');

-- CreateEnum
CREATE TYPE "InvoiceItemType" AS ENUM ('rent', 'electricity', 'water', 'deposit', 'penalty', 'discount', 'other');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('pending', 'success', 'failed', 'expired', 'refunded');

-- CreateEnum
CREATE TYPE "PaymentMethodType" AS ENUM ('cash', 'bank_transfer', 'virtual_account', 'ewallet', 'qris', 'other');

-- CreateEnum
CREATE TYPE "UtilityType" AS ENUM ('electricity', 'water');

-- CreateEnum
CREATE TYPE "UtilityBillingType" AS ENUM ('included', 'fixed', 'metered');

-- CreateEnum
CREATE TYPE "UtilityReadingStatus" AS ENUM ('draft', 'confirmed', 'invoiced');

-- CreateEnum
CREATE TYPE "AccessStatus" AS ENUM ('pending', 'active', 'suspended', 'revoked', 'expired');

-- CreateEnum
CREATE TYPE "CredentialType" AS ENUM ('pin', 'ekey', 'card', 'fingerprint');

-- CreateEnum
CREATE TYPE "CredentialStatus" AS ENUM ('pending', 'active', 'revoked', 'expired', 'failed');

-- CreateEnum
CREATE TYPE "LockDeviceStatus" AS ENUM ('active', 'inactive', 'maintenance');

-- CreateEnum
CREATE TYPE "DeviceOnlineStatus" AS ENUM ('online', 'offline', 'unknown');

-- CreateEnum
CREATE TYPE "LockCommandType" AS ENUM ('create_pin', 'delete_pin', 'create_ekey', 'revoke_ekey', 'unlock', 'sync');

-- CreateEnum
CREATE TYPE "LockCommandStatus" AS ENUM ('queued', 'processing', 'accepted', 'success', 'failed');

-- CreateEnum
CREATE TYPE "WebhookStatus" AS ENUM ('received', 'processing', 'processed', 'failed', 'ignored');

-- CreateEnum
CREATE TYPE "AutomationStatus" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "AutomationLogStatus" AS ENUM ('pending', 'success', 'failed', 'skipped');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('email', 'sms', 'whatsapp', 'push', 'in_app');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('queued', 'sent', 'failed');

-- CreateEnum
CREATE TYPE "OutboxStatus" AS ENUM ('pending', 'processing', 'completed', 'failed');

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "phone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_members" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'owner',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "properties" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "province" TEXT,
    "postalCode" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "properties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_settings" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Jakarta',
    "gracePeriodDays" INTEGER NOT NULL DEFAULT 3,
    "autoSuspendAccess" BOOLEAN NOT NULL DEFAULT false,
    "invoiceGenerationDay" INTEGER NOT NULL DEFAULT 1,
    "defaultDueDay" INTEGER NOT NULL DEFAULT 5,
    "lateFeeType" TEXT NOT NULL DEFAULT 'fixed',
    "lateFeeValue" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "property_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buildings" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "buildings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "floors" (
    "id" UUID NOT NULL,
    "buildingId" UUID NOT NULL,
    "floorNumber" INTEGER NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "floors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_types" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rooms" (
    "id" UUID NOT NULL,
    "floorId" UUID NOT NULL,
    "roomTypeId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "monthlyPrice" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "depositAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "status" "RoomStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "residents" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "userId" UUID,
    "residentCode" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "nik" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "emergencyName" TEXT,
    "emergencyPhone" TEXT,
    "status" "ResidentStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "residents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rentals" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "roomId" UUID NOT NULL,
    "rentalCode" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "billingDay" INTEGER NOT NULL DEFAULT 1,
    "rentalPrice" DECIMAL(15,2) NOT NULL,
    "depositAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "status" "RentalStatus" NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rentals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rental_residents" (
    "id" UUID NOT NULL,
    "rentalId" UUID NOT NULL,
    "residentId" UUID NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "joinedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMPTZ(6),
    "status" "ResidentStatus" NOT NULL DEFAULT 'active',

    CONSTRAINT "rental_residents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_periods" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "periodMonth" INTEGER NOT NULL,
    "periodYear" INTEGER NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "rentalId" UUID NOT NULL,
    "billingPeriodId" UUID NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "issueDate" DATE NOT NULL,
    "dueDate" DATE NOT NULL,
    "subtotal" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "discountAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "penaltyAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "paidAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'draft',
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_items" (
    "id" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "utilityReadingId" UUID,
    "itemType" "InvoiceItemType" NOT NULL DEFAULT 'other',
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(15,3) NOT NULL DEFAULT 1,
    "unitPrice" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "totalPrice" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "residentId" UUID NOT NULL,
    "paymentNumber" TEXT NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "method" "PaymentMethodType" NOT NULL,
    "paidAt" TIMESTAMPTZ(6),
    "status" "PaymentStatus" NOT NULL DEFAULT 'pending',
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_allocations" (
    "id" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_gateway_transactions" (
    "id" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "externalTransactionId" TEXT,
    "externalReference" TEXT,
    "paymentUrl" TEXT,
    "status" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(6),
    "paidAt" TIMESTAMPTZ(6),
    "rawResponse" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payment_gateway_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_webhooks" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT,
    "status" "WebhookStatus" NOT NULL DEFAULT 'received',
    "payload" JSONB NOT NULL,
    "signatureValid" BOOLEAN,
    "receivedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMPTZ(6),
    "errorMessage" TEXT,

    CONSTRAINT "payment_webhooks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_utility_configs" (
    "id" UUID NOT NULL,
    "roomId" UUID NOT NULL,
    "utilityType" "UtilityType" NOT NULL,
    "billingType" "UtilityBillingType" NOT NULL,
    "fixedAmount" DECIMAL(15,2),
    "unitPrice" DECIMAL(15,2),
    "effectiveFrom" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveUntil" DATE,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_utility_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "utility_meters" (
    "id" UUID NOT NULL,
    "roomId" UUID NOT NULL,
    "utilityType" "UtilityType" NOT NULL,
    "meterNumber" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'kWh',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "installedAt" DATE,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utility_meters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "utility_readings" (
    "id" UUID NOT NULL,
    "utilityMeterId" UUID NOT NULL,
    "readingDate" DATE NOT NULL,
    "previousValue" DECIMAL(15,3) NOT NULL,
    "currentValue" DECIMAL(15,3) NOT NULL,
    "consumption" DECIMAL(15,3) NOT NULL,
    "unitPrice" DECIMAL(15,2),
    "status" "UtilityReadingStatus" NOT NULL DEFAULT 'draft',
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utility_readings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lock_providers" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lock_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lock_accounts" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "accountName" TEXT NOT NULL,
    "externalUserId" TEXT,
    "accessTokenEncrypted" TEXT,
    "refreshTokenEncrypted" TEXT,
    "tokenExpiresAt" TIMESTAMPTZ(6),
    "status" "RecordStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "lock_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lock_devices" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "externalLockId" TEXT NOT NULL,
    "lockName" TEXT NOT NULL,
    "modelNumber" TEXT,
    "batteryLevel" INTEGER,
    "onlineStatus" "DeviceOnlineStatus" NOT NULL DEFAULT 'unknown',
    "lastSeenAt" TIMESTAMPTZ(6),
    "status" "LockDeviceStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "lock_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lock_device_rooms" (
    "id" UUID NOT NULL,
    "roomId" UUID NOT NULL,
    "lockDeviceId" UUID NOT NULL,
    "deviceRole" TEXT NOT NULL DEFAULT 'main_door',
    "assignedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unassignedAt" TIMESTAMPTZ(6),
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "lock_device_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_grants" (
    "id" UUID NOT NULL,
    "rentalId" UUID NOT NULL,
    "rentalResidentId" UUID NOT NULL,
    "residentId" UUID NOT NULL,
    "lockDeviceId" UUID NOT NULL,
    "validFrom" TIMESTAMPTZ(6) NOT NULL,
    "validUntil" TIMESTAMPTZ(6),
    "status" "AccessStatus" NOT NULL DEFAULT 'pending',
    "suspendedAt" TIMESTAMPTZ(6),
    "revokedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "access_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lock_credentials" (
    "id" UUID NOT NULL,
    "accessGrantId" UUID NOT NULL,
    "credentialType" "CredentialType" NOT NULL,
    "externalCredentialId" TEXT,
    "credentialName" TEXT,
    "validFrom" TIMESTAMPTZ(6),
    "validUntil" TIMESTAMPTZ(6),
    "status" "CredentialStatus" NOT NULL DEFAULT 'pending',
    "lastSyncedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "lock_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lock_commands" (
    "id" UUID NOT NULL,
    "lockDeviceId" UUID NOT NULL,
    "accessGrantId" UUID,
    "commandType" "LockCommandType" NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "payload" JSONB,
    "providerRequestId" TEXT,
    "status" "LockCommandStatus" NOT NULL DEFAULT 'queued',
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "requestedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "executedAt" TIMESTAMPTZ(6),
    "confirmedAt" TIMESTAMPTZ(6),
    "errorMessage" TEXT,
    "response" JSONB,

    CONSTRAINT "lock_commands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lock_events" (
    "id" UUID NOT NULL,
    "lockDeviceId" UUID NOT NULL,
    "eventType" TEXT NOT NULL,
    "eventAt" TIMESTAMPTZ(6) NOT NULL,
    "rawData" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lock_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lock_sync_logs" (
    "id" UUID NOT NULL,
    "lockDeviceId" UUID NOT NULL,
    "syncType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "message" TEXT,
    "requestData" JSONB,
    "responseData" JSONB,
    "startedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMPTZ(6),

    CONSTRAINT "lock_sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_rules" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "triggerType" TEXT NOT NULL,
    "conditions" JSONB,
    "actions" JSONB NOT NULL,
    "status" "AutomationStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "automation_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_logs" (
    "id" UUID NOT NULL,
    "ruleId" UUID NOT NULL,
    "status" "AutomationLogStatus" NOT NULL DEFAULT 'pending',
    "inputData" JSONB,
    "outputData" JSONB,
    "errorMessage" TEXT,
    "executedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_logs" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "residentId" UUID,
    "channel" "NotificationChannel" NOT NULL,
    "recipient" TEXT NOT NULL,
    "subject" TEXT,
    "message" TEXT NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'queued',
    "providerRef" TEXT,
    "errorMessage" TEXT,
    "sentAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_logs" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "userId" UUID,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "description" TEXT,
    "metadata" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL,
    "organizationId" UUID,
    "aggregateType" TEXT NOT NULL,
    "aggregateId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "OutboxStatus" NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMPTZ(6),
    "lastError" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "organization_members_userId_idx" ON "organization_members"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "organization_members_organizationId_userId_key" ON "organization_members"("organizationId", "userId");

-- CreateIndex
CREATE INDEX "properties_organizationId_status_idx" ON "properties"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "properties_organizationId_code_key" ON "properties"("organizationId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "property_settings_propertyId_key" ON "property_settings"("propertyId");

-- CreateIndex
CREATE UNIQUE INDEX "buildings_propertyId_code_key" ON "buildings"("propertyId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "floors_buildingId_floorNumber_key" ON "floors"("buildingId", "floorNumber");

-- CreateIndex
CREATE UNIQUE INDEX "room_types_propertyId_name_key" ON "room_types"("propertyId", "name");

-- CreateIndex
CREATE INDEX "rooms_roomTypeId_status_idx" ON "rooms"("roomTypeId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "rooms_floorId_code_key" ON "rooms"("floorId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "residents_userId_key" ON "residents"("userId");

-- CreateIndex
CREATE INDEX "residents_organizationId_fullName_idx" ON "residents"("organizationId", "fullName");

-- CreateIndex
CREATE UNIQUE INDEX "residents_organizationId_residentCode_key" ON "residents"("organizationId", "residentCode");

-- CreateIndex
CREATE UNIQUE INDEX "residents_organizationId_nik_key" ON "residents"("organizationId", "nik");

-- CreateIndex
CREATE INDEX "rentals_propertyId_roomId_status_idx" ON "rentals"("propertyId", "roomId", "status");

-- CreateIndex
CREATE INDEX "rentals_startDate_endDate_idx" ON "rentals"("startDate", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "rentals_organizationId_rentalCode_key" ON "rentals"("organizationId", "rentalCode");

-- CreateIndex
CREATE INDEX "rental_residents_residentId_status_idx" ON "rental_residents"("residentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "rental_residents_rentalId_residentId_key" ON "rental_residents"("rentalId", "residentId");

-- CreateIndex
CREATE UNIQUE INDEX "billing_periods_propertyId_periodMonth_periodYear_key" ON "billing_periods"("propertyId", "periodMonth", "periodYear");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_invoiceNumber_key" ON "invoices"("invoiceNumber");

-- CreateIndex
CREATE INDEX "invoices_status_dueDate_idx" ON "invoices"("status", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_rentalId_billingPeriodId_key" ON "invoices"("rentalId", "billingPeriodId");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_items_utilityReadingId_key" ON "invoice_items"("utilityReadingId");

-- CreateIndex
CREATE INDEX "invoice_items_invoiceId_idx" ON "invoice_items"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "payments_paymentNumber_key" ON "payments"("paymentNumber");

-- CreateIndex
CREATE INDEX "payments_organizationId_status_createdAt_idx" ON "payments"("organizationId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "payments_residentId_createdAt_idx" ON "payments"("residentId", "createdAt");

-- CreateIndex
CREATE INDEX "payment_allocations_invoiceId_idx" ON "payment_allocations"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_allocations_paymentId_invoiceId_key" ON "payment_allocations"("paymentId", "invoiceId");

-- CreateIndex
CREATE INDEX "payment_gateway_transactions_paymentId_status_idx" ON "payment_gateway_transactions"("paymentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "payment_gateway_transactions_provider_externalTransactionId_key" ON "payment_gateway_transactions"("provider", "externalTransactionId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_gateway_transactions_provider_externalReference_key" ON "payment_gateway_transactions"("provider", "externalReference");

-- CreateIndex
CREATE INDEX "payment_webhooks_status_receivedAt_idx" ON "payment_webhooks"("status", "receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "payment_webhooks_provider_eventId_key" ON "payment_webhooks"("provider", "eventId");

-- CreateIndex
CREATE INDEX "room_utility_configs_roomId_utilityType_isActive_idx" ON "room_utility_configs"("roomId", "utilityType", "isActive");

-- CreateIndex
CREATE INDEX "utility_meters_roomId_isActive_idx" ON "utility_meters"("roomId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "utility_meters_roomId_utilityType_meterNumber_key" ON "utility_meters"("roomId", "utilityType", "meterNumber");

-- CreateIndex
CREATE INDEX "utility_readings_status_readingDate_idx" ON "utility_readings"("status", "readingDate");

-- CreateIndex
CREATE UNIQUE INDEX "utility_readings_utilityMeterId_readingDate_key" ON "utility_readings"("utilityMeterId", "readingDate");

-- CreateIndex
CREATE UNIQUE INDEX "lock_providers_code_key" ON "lock_providers"("code");

-- CreateIndex
CREATE UNIQUE INDEX "lock_accounts_organizationId_providerId_externalUserId_key" ON "lock_accounts"("organizationId", "providerId", "externalUserId");

-- CreateIndex
CREATE INDEX "lock_devices_status_onlineStatus_idx" ON "lock_devices"("status", "onlineStatus");

-- CreateIndex
CREATE UNIQUE INDEX "lock_devices_accountId_externalLockId_key" ON "lock_devices"("accountId", "externalLockId");

-- CreateIndex
CREATE INDEX "lock_device_rooms_roomId_isActive_idx" ON "lock_device_rooms"("roomId", "isActive");

-- CreateIndex
CREATE INDEX "lock_device_rooms_lockDeviceId_isActive_idx" ON "lock_device_rooms"("lockDeviceId", "isActive");

-- CreateIndex
CREATE INDEX "access_grants_rentalId_status_idx" ON "access_grants"("rentalId", "status");

-- CreateIndex
CREATE INDEX "access_grants_residentId_status_idx" ON "access_grants"("residentId", "status");

-- CreateIndex
CREATE INDEX "access_grants_lockDeviceId_status_idx" ON "access_grants"("lockDeviceId", "status");

-- CreateIndex
CREATE INDEX "lock_credentials_accessGrantId_status_idx" ON "lock_credentials"("accessGrantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "lock_commands_idempotencyKey_key" ON "lock_commands"("idempotencyKey");

-- CreateIndex
CREATE INDEX "lock_commands_status_requestedAt_idx" ON "lock_commands"("status", "requestedAt");

-- CreateIndex
CREATE INDEX "lock_commands_lockDeviceId_requestedAt_idx" ON "lock_commands"("lockDeviceId", "requestedAt");

-- CreateIndex
CREATE INDEX "lock_events_lockDeviceId_eventAt_idx" ON "lock_events"("lockDeviceId", "eventAt");

-- CreateIndex
CREATE INDEX "lock_sync_logs_lockDeviceId_startedAt_idx" ON "lock_sync_logs"("lockDeviceId", "startedAt");

-- CreateIndex
CREATE INDEX "automation_rules_propertyId_status_idx" ON "automation_rules"("propertyId", "status");

-- CreateIndex
CREATE INDEX "automation_logs_ruleId_executedAt_idx" ON "automation_logs"("ruleId", "executedAt");

-- CreateIndex
CREATE INDEX "notification_logs_organizationId_status_createdAt_idx" ON "notification_logs"("organizationId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "activity_logs_organizationId_createdAt_idx" ON "activity_logs"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "activity_logs_entityType_entityId_idx" ON "activity_logs"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "outbox_events_status_availableAt_idx" ON "outbox_events"("status", "availableAt");

-- CreateIndex
CREATE INDEX "outbox_events_aggregateType_aggregateId_idx" ON "outbox_events"("aggregateType", "aggregateId");

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "properties" ADD CONSTRAINT "properties_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_settings" ADD CONSTRAINT "property_settings_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "floors" ADD CONSTRAINT "floors_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "buildings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_types" ADD CONSTRAINT "room_types_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_floorId_fkey" FOREIGN KEY ("floorId") REFERENCES "floors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_roomTypeId_fkey" FOREIGN KEY ("roomTypeId") REFERENCES "room_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "residents" ADD CONSTRAINT "residents_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "residents" ADD CONSTRAINT "residents_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_residents" ADD CONSTRAINT "rental_residents_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "rentals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_residents" ADD CONSTRAINT "rental_residents_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "residents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_periods" ADD CONSTRAINT "billing_periods_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "rentals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_billingPeriodId_fkey" FOREIGN KEY ("billingPeriodId") REFERENCES "billing_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_utilityReadingId_fkey" FOREIGN KEY ("utilityReadingId") REFERENCES "utility_readings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "residents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_gateway_transactions" ADD CONSTRAINT "payment_gateway_transactions_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_utility_configs" ADD CONSTRAINT "room_utility_configs_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_meters" ADD CONSTRAINT "utility_meters_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_readings" ADD CONSTRAINT "utility_readings_utilityMeterId_fkey" FOREIGN KEY ("utilityMeterId") REFERENCES "utility_meters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lock_accounts" ADD CONSTRAINT "lock_accounts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lock_accounts" ADD CONSTRAINT "lock_accounts_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "lock_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lock_devices" ADD CONSTRAINT "lock_devices_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "lock_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lock_device_rooms" ADD CONSTRAINT "lock_device_rooms_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lock_device_rooms" ADD CONSTRAINT "lock_device_rooms_lockDeviceId_fkey" FOREIGN KEY ("lockDeviceId") REFERENCES "lock_devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "rentals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_rentalResidentId_fkey" FOREIGN KEY ("rentalResidentId") REFERENCES "rental_residents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "residents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_lockDeviceId_fkey" FOREIGN KEY ("lockDeviceId") REFERENCES "lock_devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lock_credentials" ADD CONSTRAINT "lock_credentials_accessGrantId_fkey" FOREIGN KEY ("accessGrantId") REFERENCES "access_grants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lock_commands" ADD CONSTRAINT "lock_commands_lockDeviceId_fkey" FOREIGN KEY ("lockDeviceId") REFERENCES "lock_devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lock_commands" ADD CONSTRAINT "lock_commands_accessGrantId_fkey" FOREIGN KEY ("accessGrantId") REFERENCES "access_grants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lock_events" ADD CONSTRAINT "lock_events_lockDeviceId_fkey" FOREIGN KEY ("lockDeviceId") REFERENCES "lock_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lock_sync_logs" ADD CONSTRAINT "lock_sync_logs_lockDeviceId_fkey" FOREIGN KEY ("lockDeviceId") REFERENCES "lock_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_rules" ADD CONSTRAINT "automation_rules_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_logs" ADD CONSTRAINT "automation_logs_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "automation_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "residents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
