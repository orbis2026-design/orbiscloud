import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { auditLog } from "@/lib/audit";
import { upsertVaultSecret } from "@/lib/vault";
import type { Prisma } from "@prisma/client";

const schema = z.object({
  keyId: z.string().min(1),
  sharedSecret: z.string().min(16),
  activate: z.boolean().default(true),
  metadata: z.record(z.any()).optional(),
});

function correlationIdFrom(req: Request): string {
  return req.headers.get("x-correlation-id")?.trim() || crypto.randomUUID();
}

function secretNameForKeyId(keyId: string) {
  return `orbis.signature.${keyId}`;
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const correlationId = correlationIdFrom(req);
    const parsed = schema.parse(await req.json());

    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const currentActive = await tx.signatureKeyRecord.findFirst({
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
      });

      const secretRecord = await upsertVaultSecret({
        name: secretNameForKeyId(parsed.keyId),
        plaintext: parsed.sharedSecret,
        scope: "ORBIS_SIGNATURE",
        updatedBy: session.user!.id,
        status: "ACTIVE",
        tx,
      });

      const existing = await tx.signatureKeyRecord.findUnique({ where: { keyId: parsed.keyId } });
      const nextStatus = parsed.activate ? "ACTIVE" : "ROLLING";

      const signatureKey = existing
        ? await tx.signatureKeyRecord.update({
            where: { keyId: parsed.keyId },
            data: {
              status: nextStatus,
              rotatedAt: now,
              metadata: {
                ...(existing.metadata as Prisma.JsonObject),
                ...(parsed.metadata ?? {}),
                secretRecordName: secretRecord.name,
              } as Prisma.InputJsonValue,
            },
          })
        : await tx.signatureKeyRecord.create({
            data: {
              keyId: parsed.keyId,
              status: nextStatus,
              rotatedAt: now,
              metadata: {
                ...(parsed.metadata ?? {}),
                secretRecordName: secretRecord.name,
              } as Prisma.InputJsonValue,
            },
          });

      if (parsed.activate && currentActive && currentActive.keyId !== parsed.keyId) {
        await tx.signatureKeyRecord.update({
          where: { keyId: currentActive.keyId },
          data: { status: "ROLLING", rotatedAt: now },
        });
      }

      return {
        currentActiveKeyId: currentActive?.keyId ?? null,
        signatureKey,
      };
    });

    await auditLog({
      actorUserId: session.user!.id,
      actorEmail: session.user!.email ?? null,
      action: "admin.signature_key.rotate",
      targetType: "signature_key_record",
      targetId: result.signatureKey.id,
      metadata: {
        correlationId,
        oldKeyId: result.currentActiveKeyId,
        newKeyId: result.signatureKey.keyId,
        newStatus: result.signatureKey.status,
      },
    });

    return NextResponse.json({
      correlationId,
      data: {
        keyId: result.signatureKey.keyId,
        status: result.signatureKey.status,
        rotatedAt: result.signatureKey.rotatedAt,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? "Failed to rotate key" }, { status: 500 });
  }
}
