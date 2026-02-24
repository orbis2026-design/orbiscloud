import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, clearAdminAuthCookie, isAdminCookieValid } from "@/lib/admin-auth";

// Admin auth runs in service-credential mode: local admin sessions do not carry Discord identity/tokens.
type SimpleSession = {
  user: {
    id: string;
    email: string;
    role: "ADMIN";
    isOwner: true;
    username?: string;
  };
  isOwner: true;
};

export async function auth(): Promise<SimpleSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const valid = await isAdminCookieValid(token);

  if (!valid) return null;

  return {
    user: {
      id: "local-admin",
      email: "admin@local",
      role: "ADMIN",
      isOwner: true,
      username: "admin",
    },
    isOwner: true,
  };
}

export async function signOut(options?: { redirectTo?: string }) {
  "use server";
  await clearAdminAuthCookie();
  redirect(options?.redirectTo ?? "/login");
}

export async function signIn() {
  throw new Error("Use the passcode form on /login.");
}

const unsupported = async () => NextResponse.json({ error: "Not implemented" }, { status: 404 });

export const handlers = {
  GET: unsupported,
  POST: unsupported,
};
