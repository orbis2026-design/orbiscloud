import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireOwnerIdentity } from "@/lib/session";
import { prisma } from "@/lib/db";
import { auditLog } from "@/lib/audit";

export async function POST() {
  const session = await requireOwnerIdentity();
  const methods = await prisma.mfaMethod.findMany({
    where: { userId: session.user!.id, metadata: { path: ["verified"], equals: true } },
    select: { id: true, type: true, createdAt: true, lastUsedAt: true },
    orderBy: { createdAt: "asc" },
  });

  const challengeNonce = crypto.randomUUID();

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user?.email ?? null,
    action: "auth.mfa.challenge.started",
    targetType: "privilege_session",
    targetId: challengeNonce,
    metadata: { methods: methods.map((m) => ({ id: m.id, type: m.type })) },
  });

  return NextResponse.json({ challengeNonce, methods });
}
