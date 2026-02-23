import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";

export async function auditLog(input: {
  actorUserId?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
}) {
  let actorUserId = input.actorUserId ?? null;
  if (actorUserId) {
    const exists = await prisma.user.findUnique({ where: { id: actorUserId }, select: { id: true } });
    if (!exists) actorUserId = null;
  }

  await prisma.auditLog.create({
    data: {
      actorUserId,
      actorEmail: input.actorEmail ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
}
