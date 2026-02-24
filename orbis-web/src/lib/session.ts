import { auth } from "@/auth";
import type { UserRole } from "@prisma/client";
import { hasRole } from "@/lib/rbac";

export type SessionPrivilegeResolution = {
  role: UserRole;
  isOwner: boolean;
  hasAdminAccess: boolean;
};

export function resolveSessionPrivileges(session: any): SessionPrivilegeResolution {
  const role: UserRole = session?.user?.role === "ADMIN" ? "ADMIN" : "USER";
  const isOwner = role === "ADMIN";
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

export async function requireRole(allowed: UserRole[]) {
  const session = await requireSession();
  const role: UserRole = session.user.role;
  if (!hasRole(role, allowed)) throw new Error("Forbidden");
  return session;
}

export async function requireOwnerIdentity() {
  return requireRole(["ADMIN"]);
}

export async function requireOwnerStepUp(_options?: { scope?: string; destructive?: boolean }) {
  return requireRole(["ADMIN"]);
}

export async function requireOwnerAccess(_options?: { scope?: string; destructive?: boolean }) {
  return requireRole(["ADMIN"]);
}
