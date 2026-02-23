import { prisma } from "@/lib/db";

function getPrivilegeSessionDelegate(): any | null {
  const candidate = (prisma as any)?.privilegeSession;
  if (!candidate || typeof candidate.findFirst !== "function") return null;
  return candidate;
}

export async function hasActivePrivilegeSession(userId?: string | null): Promise<boolean> {
  if (!userId) return false;

  const delegate = getPrivilegeSessionDelegate();
  if (!delegate) {
    // Prisma client/schema may be behind migrations in some environments.
    // Fail closed (no active privilege) instead of throwing in auth session callback.
    return false;
  }

  try {
    const now = new Date();
    const row = await delegate.findFirst({
      where: {
        userId,
        expiresAt: { gt: now },
      },
      select: { id: true },
      orderBy: { expiresAt: "desc" },
    });
    return Boolean(row?.id);
  } catch {
    // Never crash auth session generation due to MFA store issues.
    return false;
  }
}
