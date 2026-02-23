import { requireOwnerAccess, requireOwnerIdentity } from "@/lib/session";

/** @deprecated Owner checks are centralized in src/lib/session.ts. */
export async function requireOwner() {
  return requireOwnerIdentity();
}

/** @deprecated Owner step-up activation is MFA challenge verification via /api/admin/mfa/challenge/verify. */
export async function activateOwnerStepUp() {
  throw new Error("Owner step-up is managed by MFA privilege sessions");
}

/** @deprecated Use requireOwnerAccess from src/lib/session.ts. */
export async function requireOwnerStepUp() {
  return requireOwnerAccess();
}
