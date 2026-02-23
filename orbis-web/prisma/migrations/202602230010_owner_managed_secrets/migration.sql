-- CreateEnum
CREATE TYPE "SecretRecordStatus" AS ENUM ('ACTIVE', 'DISABLED', 'REVOKED');

-- CreateEnum
CREATE TYPE "SignatureKeyStatus" AS ENUM ('ACTIVE', 'ROLLING', 'REVOKED');

-- CreateTable
CREATE TABLE "SecretRecord" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "keyVersion" INTEGER NOT NULL,
    "checksum" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "status" "SecretRecordStatus" NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "SecretRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignatureKeyRecord" (
    "id" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "status" "SignatureKeyStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rotatedAt" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "SignatureKeyRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SecretRecord_name_key" ON "SecretRecord"("name");

-- CreateIndex
CREATE INDEX "SecretRecord_scope_idx" ON "SecretRecord"("scope");

-- CreateIndex
CREATE INDEX "SecretRecord_status_idx" ON "SecretRecord"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SignatureKeyRecord_keyId_key" ON "SignatureKeyRecord"("keyId");

-- CreateIndex
CREATE INDEX "SignatureKeyRecord_status_idx" ON "SignatureKeyRecord"("status");

-- CreateIndex
CREATE INDEX "SignatureKeyRecord_createdAt_idx" ON "SignatureKeyRecord"("createdAt");
