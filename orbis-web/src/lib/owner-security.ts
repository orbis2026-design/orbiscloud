import { requireOwnerAccess, requireOwnerStepUp } from "@/lib/session";

/** @deprecated Owner checks are centralized in src/lib/session.ts. */
export const OWNER_STEP_UP_COOKIE = "__deprecated_owner_step_up_cookie";

/** @deprecated Use requireOwnerStepUp from src/lib/session.ts directly. */
export { requireOwnerStepUp };

/** @deprecated Use requireOwnerAccess from src/lib/session.ts directly. */
export async function requireOwnerNetworkRisk() {
  await requireOwnerAccess();
}

/** @deprecated Static owner step-up codes are removed in favor of MFA challenge verification. */
export function validateOwnerStepUpCode() {
  return false;
}
