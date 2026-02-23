"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { auditLog } from "@/lib/audit";
import { activateOwnerStepUp, requireOwner, requireOwnerStepUp } from "@/lib/owner-control";
import { fetchTebexPolicy, policyHash, rollbackTebexPolicy, updateTebexPolicy } from "@/lib/tebex-control";

const applySchema = z.object({
  webhookMode: z.enum(["enabled", "paused"]),
  strictUuidRequired: z.enum(["true", "false"]),
  replayLockBehavior: z.enum(["enforce", "log_only"]),
  cooldownSeconds: z.coerce.number().int().min(0).max(86400),
  reason: z.string().min(8),
  ticketId: z.string().min(2),
  confirmation: z.string().min(1),
});

const rollbackSchema = z.object({
  reason: z.string().min(8),
  ticketId: z.string().min(2),
  confirmation: z.string().min(1),
});

export async function activateOwnerStepUpAction(formData: FormData) {
  const code = String(formData.get("code") ?? "");
  await activateOwnerStepUp(code);
  revalidatePath("/admin/tebex-control");
}

export async function applyTebexPolicyAction(formData: FormData) {
  const session = await requireOwnerStepUp();
  const parsed = applySchema.safeParse({
    webhookMode: formData.get("webhookMode"),
    strictUuidRequired: formData.get("strictUuidRequired"),
    replayLockBehavior: formData.get("replayLockBehavior"),
    cooldownSeconds: formData.get("cooldownSeconds"),
    reason: formData.get("reason"),
    ticketId: formData.get("ticketId"),
    confirmation: formData.get("confirmation"),
  });
  if (!parsed.success) throw new Error("Invalid payload");
  if (parsed.data.confirmation.trim() !== "APPLY TEBEX POLICY") {
    throw new Error("Typed confirmation failed");
  }

  const accessToken = String((session as any).accessToken ?? "");
  const operator = `${(session.user as any).username ?? "owner"}#${(session as any).discordId ?? "unknown"}`;
  const before = await fetchTebexPolicy(accessToken);
  const cooldownRemaining = Math.max(
    0,
    Number(before.policy.updated_at ?? 0) + Number(before.policy.cooldown_seconds ?? 0) - Math.floor(Date.now() / 1000),
  );
  if (cooldownRemaining > 0) throw new Error(`Cooldown active (${cooldownRemaining}s remaining)`);

  const result = await updateTebexPolicy({
    discordAccessToken: accessToken,
    operator,
    reason: parsed.data.reason,
    ticketId: parsed.data.ticketId,
    patch: {
      webhook_mode: parsed.data.webhookMode,
      strict_uuid_required: parsed.data.strictUuidRequired === "true",
      replay_lock_behavior: parsed.data.replayLockBehavior,
      cooldown_seconds: parsed.data.cooldownSeconds,
    },
  });

  await auditLog({
    actorUserId: (session.user as any).id,
    actorEmail: session.user?.email ?? null,
    action: "admin.tebex_policy.update",
    targetType: "tebex_policy",
    targetId: "current",
    metadata: {
      reason: parsed.data.reason,
      ticketId: parsed.data.ticketId,
      operator,
      previousValueHash: before.hash || policyHash(before.policy),
      newValueHash: result.hash || policyHash(result.policy),
    },
  });

  revalidatePath("/admin/tebex-control");
}

export async function rollbackTebexPolicyAction(formData: FormData) {
  const session = await requireOwnerStepUp();
  const parsed = rollbackSchema.safeParse({
    reason: formData.get("reason"),
    ticketId: formData.get("ticketId"),
    confirmation: formData.get("confirmation"),
  });
  if (!parsed.success) throw new Error("Invalid rollback payload");
  if (parsed.data.confirmation.trim() !== "ROLLBACK TEBEX POLICY") {
    throw new Error("Typed confirmation failed");
  }

  const accessToken = String((session as any).accessToken ?? "");
  const operator = `${(session.user as any).username ?? "owner"}#${(session as any).discordId ?? "unknown"}`;
  const before = await fetchTebexPolicy(accessToken);
  const result = await rollbackTebexPolicy({
    discordAccessToken: accessToken,
    operator,
    reason: parsed.data.reason,
    ticketId: parsed.data.ticketId,
  });

  await auditLog({
    actorUserId: (session.user as any).id,
    actorEmail: session.user?.email ?? null,
    action: "admin.tebex_policy.rollback",
    targetType: "tebex_policy",
    targetId: "current",
    metadata: {
      reason: parsed.data.reason,
      ticketId: parsed.data.ticketId,
      operator,
      previousValueHash: before.hash || policyHash(before.policy),
      newValueHash: result.hash || policyHash(result.policy),
    },
  });

  revalidatePath("/admin/tebex-control");
}

export async function getPolicyForPage() {
  const session = await requireOwner();
  const accessToken = String((session as any).accessToken ?? "");
  if (!accessToken) throw new Error("Missing Discord token");
  return fetchTebexPolicy(accessToken);
}
