import crypto from "crypto";
import { prisma } from "@/lib/db";
import { isMissingSchemaPrismaError } from "@/lib/prisma-guards";

const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;

function base32Encode(buffer: Buffer) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += alphabet[(value << (5 - bits)) & 31];
  }

  return output;
}

function base32Decode(input: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const normalized = input.replace(/=+$/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const c of normalized) {
    const idx = alphabet.indexOf(c);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

function hmacOtp(secret: Buffer, counter: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hash = crypto.createHmac("sha1", secret).update(msg).digest();
  const offset = hash[hash.length - 1] & 0x0f;
  const code =
    ((hash[offset] & 0x7f) << 24) |
    ((hash[offset + 1] & 0xff) << 16) |
    ((hash[offset + 2] & 0xff) << 8) |
    (hash[offset + 3] & 0xff);
  return String(code % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

function totpCode(secretBase32: string, epochSeconds: number) {
  const counter = Math.floor(epochSeconds / TOTP_STEP_SECONDS);
  return hmacOtp(base32Decode(secretBase32), counter);
}

export function verifyTotp(secretBase32: string, code: string, now = Date.now()) {
  const clean = code.replace(/\s+/g, "");
  const nowSec = Math.floor(now / 1000);
  for (let drift = -1; drift <= 1; drift++) {
    if (totpCode(secretBase32, nowSec + drift * TOTP_STEP_SECONDS) === clean) {
      return true;
    }
  }
  return false;
}

function keyMaterial() {
  const source =
    process.env.MFA_ENCRYPTION_KEY?.trim() || process.env.AUTH_SECRET?.trim() || "orbis-dev-mfa";
  return crypto.createHash("sha256").update(source).digest();
}

export function encryptSecret(secret: string) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyMaterial(), iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function decryptSecret(payload: string) {
  const raw = Buffer.from(payload, "base64url");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const encrypted = raw.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", keyMaterial(), iv);
  decipher.setAuthTag(tag);
  const out = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return out.toString("utf8");
}

export function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

export function buildTotpUri(args: { secret: string; accountName: string; issuer: string }) {
  const label = encodeURIComponent(`${args.issuer}:${args.accountName}`);
  const issuer = encodeURIComponent(args.issuer);
  return `otpauth://totp/${label}?secret=${args.secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export function sha256Text(input: string | null | undefined) {
  if (!input) return null;
  return crypto.createHash("sha256").update(input).digest("hex");
}

export async function hasActivePrivilegeSession(args: {
  userId: string;
  scope: string;
  boundIpHash?: string | null;
  boundUserAgentHash?: string | null;
}) {
  const now = new Date();
  const privilegeSession = (prisma as any)?.privilegeSession;
  if (!privilegeSession?.findFirst) return null;

  try {
    const row = await privilegeSession.findFirst({
      where: {
        userId: args.userId,
        scope: args.scope,
        expiresAt: { gt: now },
        ...(args.boundIpHash ? { boundIpHash: args.boundIpHash } : {}),
        ...(args.boundUserAgentHash ? { boundUserAgentHash: args.boundUserAgentHash } : {}),
      },
      orderBy: { issuedAt: "desc" },
    });
    return row;
  } catch (error) {
    if (isMissingSchemaPrismaError(error)) {
      console.warn({
        event: "owner_mfa_schema_unavailable",
        operation: "privilegeSession.findFirst",
        fallback: "no_active_privilege_session",
        code: (error as { code?: string }).code ?? null,
        message: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
    throw error;
  }
}

export async function warnPrivilegeSessionSchemaOnStartup() {
  const g = globalThis as any;
  if (g.__orbisPrivilegeSessionSchemaStartupChecked) return;
  g.__orbisPrivilegeSessionSchemaStartupChecked = true;

  const privilegeSession = (prisma as any)?.privilegeSession;
  if (!privilegeSession?.findFirst) {
    console.warn({
      event: "owner_mfa_schema_unavailable",
      operation: "startup.privilegeSession.delegate_check",
      fallback: "owner_step_up_required",
      reason: "prisma_delegate_missing",
    });
    return;
  }

  try {
    await privilegeSession.findFirst({ where: { id: "__orbis_schema_probe__" }, select: { id: true } });
  } catch (error) {
    if (isMissingSchemaPrismaError(error)) {
      console.warn({
        event: "owner_mfa_schema_unavailable",
        operation: "startup.privilegeSession.findFirst",
        fallback: "owner_step_up_required",
        code: (error as { code?: string }).code ?? null,
        message: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    console.warn({
      event: "owner_mfa_schema_probe_failed",
      operation: "startup.privilegeSession.findFirst",
      message: error instanceof Error ? error.message : String(error),
    });
  }
}
