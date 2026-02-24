import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { fetchStorefrontAccess } from "@/lib/orbis-cloud";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const discordId = String((session as any).discordId ?? "").trim() || null;
  const role = String((session.user as any).role ?? "USER");
  const isOwner = Boolean((session as any).isOwner ?? (session.user as any).isOwner);
  const accessToken = String((session as any).accessToken ?? "").trim();

  let cloudAccess: Record<string, unknown> = { error: "missing_discord_access_token" };
  if (accessToken) {
    try {
      const access = await fetchStorefrontAccess({ discordAccessToken: accessToken });
      cloudAccess = { discord_id: access.discordId, is_admin: access.isAdmin, is_owner: access.isOwner };
    } catch (error) {
      cloudAccess = { error: error instanceof Error ? error.message : "unknown_cloud_access_error" };
    }
  }

  return NextResponse.json({
    ok: true,
    effectiveSession: { discordId, role, isOwner },
    cloudAccess,
  });
}
