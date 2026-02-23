import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { auditLog } from "@/lib/audit";

const schema = z.object({
  keyId: z.string().min(1),
  reason: z.string().max(400).optional(),
});

function correlationIdFrom(req: Request): string {
  return req.headers.get("x-correlation-id")?.trim() || crypto.randomUUID();
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const correlationId = correlationIdFrom(req);
    const parsed = schema.parse(await req.json());

    const updated = await prisma.signatureKeyRecord.update({
      where: { keyId: parsed.keyId },
      data: { status: "REVOKED", rotatedAt: new Date() },
    });

    await prisma.secretRecord.updateMany({
      where: { name: `orbis.signature.${parsed.keyId}` },
      data: { status: "REVOKED", updatedBy: session.user!.id },
    });

    await auditLog({
      actorUserId: session.user!.id,
      actorEmail: session.user!.email ?? null,
      action: "admin.signature_key.revoke",
      targetType: "signature_key_record",
      targetId: updated.id,
      metadata: {
        correlationId,
        oldKeyId: updated.keyId,
        newKeyId: null,
        reason: parsed.reason ?? null,
      },
    });

    return NextResponse.json({
      correlationId,
      data: {
        keyId: updated.keyId,
        status: updated.status,
        rotatedAt: updated.rotatedAt,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? "Failed to revoke key" }, { status: 500 });
  }
}
