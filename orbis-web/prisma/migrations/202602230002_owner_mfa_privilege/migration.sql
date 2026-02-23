-- CreateEnum
CREATE TYPE "MfaMethodType" AS ENUM ('TOTP', 'WEBAUTHN');

-- CreateTable
CREATE TABLE "MfaMethod" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "MfaMethodType" NOT NULL,
    "encryptedSecret" TEXT,
    "publicKey" JSONB,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "MfaMethod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivilegeSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "boundIpHash" TEXT,
    "boundUserAgentHash" TEXT,

    CONSTRAINT "PrivilegeSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MfaMethod_userId_type_idx" ON "MfaMethod"("userId", "type");
CREATE INDEX "MfaMethod_createdAt_idx" ON "MfaMethod"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PrivilegeSession_nonce_key" ON "PrivilegeSession"("nonce");
CREATE INDEX "PrivilegeSession_userId_scope_expiresAt_idx" ON "PrivilegeSession"("userId", "scope", "expiresAt");
CREATE INDEX "PrivilegeSession_issuedAt_idx" ON "PrivilegeSession"("issuedAt");
