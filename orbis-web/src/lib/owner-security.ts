import { cookies, headers } from "next/headers";
import { requireRole } from "@/lib/session";

export const OWNER_STEP_UP_COOKIE = "orbis_owner_step_up";

async function getClientIp() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for") ?? "";
  return forwarded.split(",")[0]?.trim() ?? "";
}

export async function requireOwnerStepUp() {
  await requireRole(["ADMIN"]);
  const cookieStore = await cookies();
  const value = cookieStore.get(OWNER_STEP_UP_COOKIE)?.value;
  if (value !== "1") {
    throw new Error("Owner step-up required");
  }
}

export async function requireOwnerNetworkRisk() {
  await requireRole(["ADMIN"]);
  const h = await headers();
  const ip = await getClientIp();

  const allowedIps = (process.env.OWNER_ALLOWED_IPS ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  if (allowedIps.length > 0 && !allowedIps.includes(ip)) {
    throw new Error("Owner IP check failed");
  }

  const maxRisk = Number(process.env.OWNER_MAX_RISK_SCORE ?? "40");
  const risk = Number(h.get("x-orbis-risk-score") ?? "0");
  if (Number.isFinite(risk) && risk > maxRisk) {
    throw new Error("Owner risk check failed");
  }
}

export function validateOwnerStepUpCode(input: string) {
  const expected = process.env.OWNER_STEP_UP_CODE ?? "orbis-owner";
  return input.trim().length > 0 && input === expected;
}
