import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/session";
import { prisma } from "@/lib/db";
import { auditLog } from "@/lib/audit";
import { decryptSecret, verifyTotp } from "@/lib/mfa";

const verifySchema = z.object({
  methodId: z.string().min(1),
  code: z.string().min(6).max(12),
});

export async function POST(req: Request) {
  const session = await requireRole(["ADMIN"]);
  const json = await req.json().catch(() => null);
  const parsed = verifySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid MFA verify payload" }, { status: 400 });
  }

  const method = await prisma.mfaMethod.findFirst({
    where: { id: parsed.data.methodId, userId: session.user!.id, type: "TOTP" },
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
      action: "auth.mfa.enroll.failed",
      targetType: "mfa_method",
      targetId: method.id,
      metadata: { type: "TOTP", reason: "invalid_code" },
    });
    return NextResponse.json({ error: "Invalid one-time code" }, { status: 401 });
  }

  await prisma.mfaMethod.update({
    where: { id: method.id },
    data: {
      metadata: { verified: true },
      lastUsedAt: new Date(),
    },
  });

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user?.email ?? null,
    action: "auth.mfa.enroll.completed",
    targetType: "mfa_method",
    targetId: method.id,
    metadata: { type: "TOTP" },
  });

  return NextResponse.json({ ok: true, methodId: method.id });
}
