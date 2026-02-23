import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import type { Prisma, PrismaClient } from "@prisma/client";

if (typeof window !== "undefined") {
  throw new Error("vault.ts is server-only");
}


type SecretRecordClient = PrismaClient | Prisma.TransactionClient;

const envelopeSchema = z.object({
  alg: z.literal("aes-256-gcm+wrapped-dek-v1"),
  wrappedDek: z.string().min(1),
  wrapIv: z.string().min(1),
  wrapTag: z.string().min(1),
  dataIv: z.string().min(1),
  dataTag: z.string().min(1),
  payload: z.string().min(1),
});

function b64ToBuf(value: string): Buffer {
  return Buffer.from(value, "base64");
}

function bufToB64(value: Buffer): string {
  return value.toString("base64");
}

function checksumHex(plaintext: string): string {
  return crypto.createHash("sha256").update(plaintext, "utf8").digest("hex");
}

function getMasterKey(): { key: Buffer; version: number } {
  const raw = process.env.ORBIS_VAULT_MASTER_KEY?.trim();
  if (!raw) throw new Error("Missing ORBIS_VAULT_MASTER_KEY");

  const versionRaw = process.env.ORBIS_VAULT_MASTER_KEY_VERSION?.trim();
  const version = versionRaw ? Number(versionRaw) : 1;
  if (!Number.isInteger(version) || version <= 0) {
    throw new Error("Invalid ORBIS_VAULT_MASTER_KEY_VERSION");
  }

  const key = b64ToBuf(raw);
  if (key.length !== 32) {
    throw new Error("ORBIS_VAULT_MASTER_KEY must decode to exactly 32 bytes (base64)");
  }

  return { key, version };
}

function wrapDek(dek: Buffer, masterKey: Buffer) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", masterKey, iv);
  const wrapped = Buffer.concat([cipher.update(dek), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    wrappedDek: bufToB64(wrapped),
    wrapIv: bufToB64(iv),
    wrapTag: bufToB64(tag),
  };
}

function unwrapDek(envelope: z.infer<typeof envelopeSchema>, masterKey: Buffer): Buffer {
  const decipher = crypto.createDecipheriv("aes-256-gcm", masterKey, b64ToBuf(envelope.wrapIv));
  decipher.setAuthTag(b64ToBuf(envelope.wrapTag));
  return Buffer.concat([decipher.update(b64ToBuf(envelope.wrappedDek)), decipher.final()]);
}

function encryptPayload(plaintext: string, dek: Buffer) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", dek, iv);
  const payload = Buffer.concat([cipher.update(Buffer.from(plaintext, "utf8")), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    dataIv: bufToB64(iv),
    dataTag: bufToB64(tag),
    payload: bufToB64(payload),
  };
}

function decryptPayload(envelope: z.infer<typeof envelopeSchema>, dek: Buffer): string {
  const decipher = crypto.createDecipheriv("aes-256-gcm", dek, b64ToBuf(envelope.dataIv));
  decipher.setAuthTag(b64ToBuf(envelope.dataTag));
  const plainBuf = Buffer.concat([decipher.update(b64ToBuf(envelope.payload)), decipher.final()]);
  return plainBuf.toString("utf8");
}

export async function upsertVaultSecret(input: {
  name: string;
  plaintext: string;
  scope: string;
  updatedBy: string;
  status?: "ACTIVE" | "DISABLED" | "REVOKED";
  tx?: SecretRecordClient;
}) {
  if (!input.name.trim()) throw new Error("Secret name is required");
  if (!input.scope.trim()) throw new Error("Secret scope is required");
  if (!input.updatedBy.trim()) throw new Error("updatedBy is required");

  const { key: masterKey, version } = getMasterKey();
  const dek = crypto.randomBytes(32);
  const wrapped = wrapDek(dek, masterKey);
  const encrypted = encryptPayload(input.plaintext, dek);

  const envelope = {
    alg: "aes-256-gcm+wrapped-dek-v1" as const,
    ...wrapped,
    ...encrypted,
  };

  const checksum = checksumHex(input.plaintext);

  const db = input.tx ?? prisma;

  return db.secretRecord.upsert({
    where: { name: input.name },
    update: {
      ciphertext: JSON.stringify(envelope),
      keyVersion: version,
      checksum,
      scope: input.scope,
      updatedBy: input.updatedBy,
      status: input.status ?? "ACTIVE",
    },
    create: {
      name: input.name,
      ciphertext: JSON.stringify(envelope),
      keyVersion: version,
      checksum,
      scope: input.scope,
      updatedBy: input.updatedBy,
      status: input.status ?? "ACTIVE",
    },
  });
}

export async function readVaultSecret(name: string, tx?: SecretRecordClient): Promise<string> {
  const record = await (tx ?? prisma).secretRecord.findUnique({ where: { name } });
  if (!record) throw new Error(`Secret not found: ${name}`);
  if (record.status !== "ACTIVE") throw new Error(`Secret is not active: ${name}`);

  const envelope = envelopeSchema.parse(JSON.parse(record.ciphertext));
  const { key: masterKey } = getMasterKey();
  const dek = unwrapDek(envelope, masterKey);
  const plaintext = decryptPayload(envelope, dek);
  const digest = checksumHex(plaintext);

  if (digest !== record.checksum) {
    throw new Error(`Vault tamper check failed for ${name}`);
  }

  return plaintext;
}

export async function listVaultSecrets(scope?: string, tx?: SecretRecordClient) {
  return (tx ?? prisma).secretRecord.findMany({
    where: scope ? { scope } : undefined,
    select: {
      id: true,
      name: true,
      keyVersion: true,
      checksum: true,
      scope: true,
      updatedBy: true,
      updatedAt: true,
      status: true,
    },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getActiveSignatureKey(tx?: SecretRecordClient) {
  return (tx ?? prisma).signatureKeyRecord.findFirst({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
  });
}

export async function createSignatureKeyRecord(input: {
  keyId: string;
  status: "ACTIVE" | "ROLLING" | "REVOKED";
  metadata?: Record<string, unknown>;
  rotatedAt?: Date;
  tx?: SecretRecordClient;
}) {
  return (input.tx ?? prisma).signatureKeyRecord.create({
    data: {
      keyId: input.keyId,
      status: input.status,
      metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
      rotatedAt: input.rotatedAt,
    },
  });
}
