import { auth } from "@/auth";
import type { UserRole } from "@prisma/client";
import { hasRole } from "@/lib/rbac";
import { headers } from "next/headers";
import { hasActivePrivilegeSession, sha256Text } from "@/lib/mfa";

export async function requireSession() {
  const session = await auth();
  if (!session?.user) throw new Error("Unauthorized");
  return session;
}

export async function requireRole(allowed: UserRole[]) {
  const session = await requireSession();
  const role = (session.user as any).role as UserRole;
  if (!hasRole(role, allowed)) throw new Error("Forbidden");
  return session;
}

export async function requireOwnerStepUp(options?: { scope?: string; destructive?: boolean }) {
  const session = await requireRole(["ADMIN"]);
  const scope = options?.scope ?? "OWNER";
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  const ua = h.get("user-agent") || null;

  const active = await hasActivePrivilegeSession({
    userId: session.user!.id,
    scope,
    boundIpHash: sha256Text(ip),
    boundUserAgentHash: sha256Text(ua),
  });

  if (!active) {
    throw new Error("Owner step-up required");
  }

  if (options?.destructive) {
    const ageMs = Date.now() - active.issuedAt.getTime();
    if (ageMs > 5 * 60 * 1000) {
      throw new Error("Recent re-authentication required for destructive action");
    }
  }

  return session;
}
