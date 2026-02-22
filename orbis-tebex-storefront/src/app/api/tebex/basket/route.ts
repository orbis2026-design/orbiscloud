import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { fetchLinkedAccountsForDiscord } from "@/lib/orbis-cloud";
import { tebexPost } from "@/lib/tebex";

function clientIp(req: Request): string | undefined {
  // Works on most hosts: "x-forwarded-for: client, proxy1, proxy2"
  const xff = req.headers.get("x-forwarded-for");
  if (!xff) return undefined;
  return xff.split(",")[0]?.trim() || undefined;
}

function normUuid(u: string): string {
  return u.trim().toLowerCase();
}

export async function POST(req: Request) {
  const token = process.env.TEBEX_WEBSTORE_TOKEN!;

  const session = await getServerSession(authOptions);
  const accessToken = (session as any)?.accessToken as string | undefined;
  const discordId = (session as any)?.discordId as string | undefined;

  if (!accessToken || !discordId) {
    return NextResponse.json({ error: "Discord authentication required" }, { status: 401 });
  }

  const { uuid } = await req.json();
  if (!uuid || typeof uuid !== "string") {
    return NextResponse.json({ error: "uuid is required" }, { status: 400 });
  }

  // Verify the requested UUID belongs to this Discord account.
  const accounts = await fetchLinkedAccountsForDiscord(accessToken, discordId);
  const target = accounts.find((a) => normUuid(a.uuid) === normUuid(uuid));
  if (!target) {
    return NextResponse.json({ error: "UUID is not linked to this Discord" }, { status: 403 });
  }

  const ip = clientIp(req);

  const body: Record<string, unknown> = {
    complete_url: `${process.env.PUBLIC_BASE_URL}/checkout?done=1`,
    cancel_url: `${process.env.PUBLIC_BASE_URL}/cart`,
    complete_auto_redirect: true,
    username: target.ign,

    // IMPORTANT: Storefront-only enforcement.
    // Orbis Cloud rejects any fulfillment missing custom.orbis_uuid.
    custom: {
      orbis_uuid: target.uuid,
      orbis_ign: target.ign,
      orbis_discord_id: target.discordId,
    },
  };

  // Tebex requires IP if you create basket server-side (helps with fraud checks).
  if (ip) body.ip_address = ip;

  const basket = await tebexPost(token, "/baskets", body);
  return NextResponse.json(basket);
}
