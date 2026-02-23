import crypto from "crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { requireOwnerIdentity } from "@/lib/session";
import { prisma } from "@/lib/db";
import { auditLog } from "@/lib/audit";
import { decryptSecret, sha256Text, verifyTotp } from "@/lib/mfa";

const verifySchema = z.object({
  methodId: z.string().min(1),
  code: z.string().min(6).max(12),
  scope: z.string().min(1).max(64).default("OWNER"),
});

export async function POST(req: Request) {
  const session = await requireOwnerIdentity();
  const json = await req.json().catch(() => null);
  const parsed = verifySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid MFA challenge payload" }, { status: 400 });
  }

  const method = await prisma.mfaMethod.findFirst({
    where: {
      id: parsed.data.methodId,
      userId: session.user!.id,
      type: "TOTP",
      metadata: { path: ["verified"], equals: true },
    },
  });

  if (!method?.encryptedSecret) {
    return NextResponse.json({ error: "MFA method not found" }, { status: 404 });
  }

  const secret = decryptSecret(method.encryptedSecret);
  const ok = verifyTotp(secret, parsed.data.code);

  if (!ok) {
    await auditLog({
      actorUserId: session.user!.id,
      actorEmail: session.user?.email ?? null,
      action: "auth.mfa.challenge.failed",
      targetType: "mfa_method",
      targetId: method.id,
      metadata: { type: "TOTP", scope: parsed.data.scope, reason: "invalid_code" },
    });
    return NextResponse.json({ error: "Invalid one-time code" }, { status: 401 });
  }

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  const ua = h.get("user-agent") || null;

  const now = Date.now();
  const privilege = await prisma.privilegeSession.create({
    data: {
      userId: session.user!.id,
      scope: parsed.data.scope,
      nonce: crypto.randomUUID(),
      issuedAt: new Date(now),
      expiresAt: new Date(now + 30 * 60 * 1000),
      boundIpHash: sha256Text(ip),
      boundUserAgentHash: sha256Text(ua),
    },
  });

  await prisma.mfaMethod.update({ where: { id: method.id }, data: { lastUsedAt: new Date() } });

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user?.email ?? null,
    action: "auth.mfa.challenge.verified",
    targetType: "privilege_session",
    targetId: privilege.id,
    metadata: {
      methodId: method.id,
      scope: parsed.data.scope,
      expiresAt: privilege.expiresAt.toISOString(),
    },
  });

  return NextResponse.json({
    ok: true,
    scope: parsed.data.scope,
    expiresAt: privilege.expiresAt.toISOString(),
  });
}
