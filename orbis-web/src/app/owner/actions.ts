"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { auditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { OWNER_STEP_UP_COOKIE, validateOwnerStepUpCode } from "@/lib/owner-security";

function assertTarget(target: string) {
  if (target !== "DEV_LOCAL" && target !== "PROD_KINETIC") {
    throw new Error("Invalid target");
  }
  return target;
}

async function logOwnerAction(action: string, metadata: Record<string, unknown>) {
  const session = await requireRole(["ADMIN"]);
  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action,
    targetType: "owner_command_center",
    metadata,
  });
}

export async function verifyOwnerStepUpAction(formData: FormData) {
  const session = await requireRole(["ADMIN"]);
  const code = String(formData.get("stepUpCode") ?? "");

  if (!validateOwnerStepUpCode(code)) {
    throw new Error("Invalid step-up code");
  }

  const cookieStore = await cookies();
  cookieStore.set(OWNER_STEP_UP_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60,
  });

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action: "owner.stepup.verified",
    targetType: "owner_session",
  });

  revalidatePath("/owner");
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
