import crypto from "crypto";
import { orbisSignedFetch } from "@/lib/orbis-cloud";

export type TebexPolicy = {
  webhook_mode: "enabled" | "paused";
  strict_uuid_required: boolean;
  replay_lock_behavior: "enforce" | "log_only";
  cooldown_seconds: number;
  updated_at?: number | null;
  updated_by?: string | null;
};

export function policyHash(policy: TebexPolicy): string {
  const canon = JSON.stringify({
    webhook_mode: policy.webhook_mode,
    strict_uuid_required: policy.strict_uuid_required,
    replay_lock_behavior: policy.replay_lock_behavior,
    cooldown_seconds: policy.cooldown_seconds,
  });
  return crypto.createHash("sha256").update(canon).digest("hex");
}

export async function fetchTebexPolicy(discordAccessToken: string) {
  return (await orbisSignedFetch("/config/tebex/policy", {
    method: "GET",
    bearerDiscordToken: discordAccessToken,
  })) as { policy: TebexPolicy; hash: string };
}

export async function updateTebexPolicy(input: {
  discordAccessToken: string;
  operator: string;
  reason: string;
  ticketId: string;
  patch: Partial<TebexPolicy>;
}) {
  return (await orbisSignedFetch("/config/tebex/policy", {
    method: "POST",
    bearerDiscordToken: input.discordAccessToken,
    body: {
      operator: input.operator,
      reason: input.reason,
      ticket_id: input.ticketId,
      policy: input.patch,
    },
  })) as { ok: boolean; policy: TebexPolicy; hash: string };
}

export async function rollbackTebexPolicy(input: {
  discordAccessToken: string;
  operator: string;
  reason: string;
  ticketId: string;
}) {
  return (await orbisSignedFetch("/config/tebex/policy/rollback", {
    method: "POST",
    bearerDiscordToken: input.discordAccessToken,
    body: {
      operator: input.operator,
      reason: input.reason,
      ticket_id: input.ticketId,
    },
  })) as { ok: boolean; policy: TebexPolicy; hash: string };
}
