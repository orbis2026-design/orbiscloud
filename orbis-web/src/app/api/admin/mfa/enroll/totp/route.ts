import { NextResponse } from "next/server";
import { requireRole } from "@/lib/session";
import { prisma } from "@/lib/db";
import { auditLog } from "@/lib/audit";
import { buildTotpUri, encryptSecret, generateTotpSecret } from "@/lib/mfa";

export async function POST() {
  const session = await requireRole(["ADMIN"]);
  const secret = generateTotpSecret();
  const encryptedSecret = encryptSecret(secret);

  const method = await prisma.mfaMethod.create({
    data: {
      userId: session.user!.id,
      type: "TOTP",
      encryptedSecret,
      metadata: { verified: false },
    },
    select: { id: true, createdAt: true },
  });

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user?.email ?? null,
    action: "auth.mfa.enroll.started",
    targetType: "mfa_method",
    targetId: method.id,
    metadata: { type: "TOTP" },
  });

  const issuer = process.env.MFA_TOTP_ISSUER?.trim() || "Orbis Cloud";
  const accountName =
    session.discordUsername ?? session.user?.username ?? session.user?.id ?? "owner";

  return NextResponse.json({
    methodId: method.id,
    type: "TOTP",
    secret,
    otpauthUrl: buildTotpUri({ secret, issuer, accountName }),
    createdAt: method.createdAt.toISOString(),
  });
}
