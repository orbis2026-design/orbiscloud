import { auth } from "@/auth";
import type { UserRole } from "@prisma/client";
import { hasRole } from "@/lib/rbac";
import { headers } from "next/headers";
import { auditLog } from "@/lib/audit";
import { hasActivePrivilegeSession, sha256Text } from "@/lib/mfa";
import { configuredOwnerDiscordIds } from "@/lib/owner-config";

export type SessionPrivilegeResolution = {
  role: UserRole;
  isOwner: boolean;
  hasAdminAccess: boolean;
};

export function resolveSessionPrivileges(session: any): SessionPrivilegeResolution {
  const explicitRole = String((session?.user as any)?.role ?? "").toUpperCase();
  const isConfiguredOwner = Boolean((session as any)?.isOwner ?? (session?.user as any)?.isOwner);
  const discordId = String((session as any)?.discordId ?? "").trim();
  const isDiscordOwner = discordId ? configuredOwnerDiscordIds().has(discordId) : false;
  const isOwner = isConfiguredOwner || isDiscordOwner;

  const role: UserRole = isOwner
    ? "ADMIN"
    : explicitRole === "ADMIN" || explicitRole === "USER"
      ? (explicitRole as UserRole)
      : "USER";
  return {
    role,
    isOwner,
    hasAdminAccess: role === "ADMIN",
  };
}

export async function requireSession() {
  const session = await auth();
  if (!session?.user) throw new Error("Unauthorized");
  return session;
}

function resolveSessionRole(session: any): UserRole {
  return resolveSessionPrivileges(session).role;
}

export async function requireRole(allowed: UserRole[]) {
  const session = await requireSession();
  const role = resolveSessionRole(session);
  (session.user as any).role = role;
  if (!hasRole(role, allowed)) throw new Error("Forbidden");
  return session;
}


function readOwnerPolicyFromHeaders(h: Headers) {
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  const ua = h.get("user-agent") || null;
  const risk = Number(h.get("x-orbis-risk-score") ?? "0");
  const allowedIps = (process.env.OWNER_ALLOWED_IPS ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const maxRisk = Number(process.env.OWNER_MAX_RISK_SCORE ?? "40");
  return { ip, ua, risk, allowedIps, maxRisk };
}

export async function requireOwnerIdentity() {
  const session = await requireRole(["ADMIN"]);
  const discordId = String((session as any).discordId ?? "").trim();
  const ownerIds = configuredOwnerDiscordIds();

  if (!discordId || ownerIds.size === 0 || !ownerIds.has(discordId)) {
    await auditLog({
      actorUserId: session.user?.id ?? null,
      actorEmail: session.user?.email ?? null,
      action: "owner.access.denied.not_owner",
      targetType: "owner_panel",
      metadata: {
        discordId: discordId || null,
        ownerIdsConfigured: ownerIds.size > 0,
      },
    });
    throw new Error("Forbidden (owner only)");
  }

  return session;
}

export async function requireOwnerStepUp(options?: { scope?: string; destructive?: boolean }) {
  const session = await requireOwnerIdentity();
  const scope = options?.scope ?? "OWNER";
  const h = await headers();
  const { ip, ua } = readOwnerPolicyFromHeaders(h);

  const active = await hasActivePrivilegeSession({
    userId: session.user!.id,
    scope,
    boundIpHash: sha256Text(ip),
    boundUserAgentHash: sha256Text(ua),
  });

  if (!active) {
    await auditLog({
      actorUserId: session.user?.id ?? null,
      actorEmail: session.user?.email ?? null,
      action: "owner.access.denied.missing_mfa",
      targetType: "owner_panel",
      metadata: { scope, reason: "no_active_privilege_session" },
      ip,
      userAgent: ua,
    });
    throw new Error("Owner step-up required");
  }

  if (options?.destructive) {
    const ageMs = Date.now() - active.issuedAt.getTime();
    if (ageMs > 5 * 60 * 1000) {
      await auditLog({
        actorUserId: session.user?.id ?? null,
        actorEmail: session.user?.email ?? null,
        action: "owner.access.denied.missing_mfa",
        targetType: "owner_panel",
        metadata: {
          scope,
          reason: "recent_reauth_required",
          issuedAt: active.issuedAt.toISOString(),
        },
        ip,
        userAgent: ua,
      });
      throw new Error("Recent re-authentication required for destructive action");
    }
  }

  return session;
}

export async function requireOwnerAccess(options?: { scope?: string; destructive?: boolean }) {
  const session = await requireOwnerStepUp(options);
  const h = await headers();
  const { ip, ua, risk, allowedIps, maxRisk } = readOwnerPolicyFromHeaders(h);

  if (allowedIps.length > 0 && (!ip || !allowedIps.includes(ip))) {
    await auditLog({
      actorUserId: session.user?.id ?? null,
      actorEmail: session.user?.email ?? null,
      action: "owner.access.denied.risk",
      targetType: "owner_panel",
      metadata: { reason: "ip_not_allowed", ip, allowedIps },
      ip,
      userAgent: ua,
    });
    throw new Error("Owner IP check failed");
  }

  if (Number.isFinite(risk) && risk > maxRisk) {
    await auditLog({
      actorUserId: session.user?.id ?? null,
      actorEmail: session.user?.email ?? null,
      action: "owner.access.denied.risk",
      targetType: "owner_panel",
      metadata: { reason: "risk_too_high", risk, maxRisk },
      ip,
      userAgent: ua,
    });
    throw new Error("Owner risk check failed");
  }

  return session;
}
