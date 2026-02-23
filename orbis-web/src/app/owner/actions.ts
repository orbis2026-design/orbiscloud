"use server";

import { auditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { requireOwnerAccess } from "@/lib/session";

function assertTarget(target: string) {
  if (target !== "DEV_LOCAL" && target !== "PROD_KINETIC") {
    throw new Error("Invalid target");
  }
  return target;
}

async function logOwnerAction(action: string, metadata: Record<string, unknown>) {
  const session = await requireOwnerAccess({ destructive: true });
  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action,
    targetType: "owner_command_center",
    metadata,
  });
}

export async function runOwnerCommandAction(formData: FormData) {
  const command = String(formData.get("command") ?? "");
  const target = assertTarget(String(formData.get("target") ?? "PROD_KINETIC"));

  await logOwnerAction(`owner.command.${command}`, { target });

  await prisma.siteEvent.create({
    data: {
      type: `owner.command.${command}`,
      metadata: { target, initiatedAt: new Date().toISOString() },
    },
  });
}

export async function emergencyControlAction(formData: FormData) {
  const control = String(formData.get("control") ?? "");
  const target = assertTarget(String(formData.get("target") ?? "PROD_KINETIC"));

  await logOwnerAction(`owner.emergency.${control}`, { target, oneClick: true });

  await prisma.siteEvent.create({
    data: {
      type: `owner.emergency.${control}`,
      metadata: { target, oneClick: true, initiatedAt: new Date().toISOString() },
    },
  });
}
