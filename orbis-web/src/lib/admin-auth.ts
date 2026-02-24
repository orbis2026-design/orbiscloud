import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "orbis_admin_auth";

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function expectedAdminCookieValue(): Promise<string> {
  const hashFromEnv = process.env.ADMIN_PASSCODE_HASH?.trim().toLowerCase();
  if (hashFromEnv) return hashFromEnv;

  const passcode = process.env.ADMIN_PASSCODE?.trim();
  if (!passcode) {
    throw new Error("Missing ADMIN_PASSCODE or ADMIN_PASSCODE_HASH");
  }

  return sha256Hex(passcode);
}

export async function verifyAdminPasscode(input: string): Promise<boolean> {
  const normalizedInput = input.trim();
  if (!normalizedInput) return false;
  const expected = await expectedAdminCookieValue();
  const actual = await sha256Hex(normalizedInput);
  return actual === expected;
}

export async function isAdminCookieValid(value: string | undefined | null): Promise<boolean> {
  if (!value) return false;
  const expected = await expectedAdminCookieValue();
  return value === expected;
}

export async function setAdminAuthCookie() {
  const value = await expectedAdminCookieValue();
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearAdminAuthCookie() {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
