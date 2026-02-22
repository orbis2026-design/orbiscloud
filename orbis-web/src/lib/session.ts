import { auth } from "@/auth";
import type { UserRole } from "@prisma/client";
import { hasRole } from "@/lib/rbac";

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
