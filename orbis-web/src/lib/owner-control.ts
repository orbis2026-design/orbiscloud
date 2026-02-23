import crypto from "crypto";
import { cookies } from "next/headers";
import { requireRole } from "@/lib/session";

const STEP_UP_COOKIE = "orbis_owner_step_up";
const STEP_UP_TTL_SECONDS = 10 * 60;

function ownerIds(): Set<string> {
  const raw = process.env.ORBIS_OWNER_DISCORD_IDS ?? "";
  return new Set(raw.split(",").map((x) => x.trim()).filter(Boolean));
}

function stepUpSecret(): string {
  const value = process.env.ORBIS_OWNER_STEP_UP_SECRET?.trim();
  if (!value) throw new Error("Missing ORBIS_OWNER_STEP_UP_SECRET");
  return value;
}

function stepUpCode(): string {
  const value = process.env.ORBIS_OWNER_STEP_UP_CODE?.trim();
  if (!value) throw new Error("Missing ORBIS_OWNER_STEP_UP_CODE");
  return value;
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", stepUpSecret()).update(payload).digest("hex");
}

export async function requireOwner() {
  const session = await requireRole(["ADMIN"]);
  const discordId = String((session as any).discordId ?? "").trim();
  if (!ownerIds().has(discordId)) throw new Error("Forbidden (owner only)");
  return session;
}

export async function activateOwnerStepUp(inputCode: string) {
  const session = await requireOwner();
  if (inputCode.trim() !== stepUpCode()) throw new Error("Invalid step-up code");
  const now = Math.floor(Date.now() / 1000);
  const exp = now + STEP_UP_TTL_SECONDS;
  const ownerDiscordId = String((session as any).discordId ?? "");
  const payload = `${ownerDiscordId}.${exp}`;
  const value = `${payload}.${sign(payload)}`;
  const jar = await cookies();
  jar.set(STEP_UP_COOKIE, value, {
    httpOnly: true,
    sameSite: "strict",
    secure: true,
    path: "/",
    maxAge: STEP_UP_TTL_SECONDS,
  });
}

export async function requireOwnerStepUp() {
  const session = await requireOwner();
  const ownerDiscordId = String((session as any).discordId ?? "");
  const jar = await cookies();
  const raw = jar.get(STEP_UP_COOKIE)?.value ?? "";
  const [did, expRaw, sig] = raw.split(".");
  if (!did || !expRaw || !sig) throw new Error("Owner step-up required");
  const payload = `${did}.${expRaw}`;
  if (sign(payload) !== sig) throw new Error("Owner step-up required");
  if (did !== ownerDiscordId) throw new Error("Owner step-up required");
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) >= exp) throw new Error("Owner step-up expired");
  return session;
}
