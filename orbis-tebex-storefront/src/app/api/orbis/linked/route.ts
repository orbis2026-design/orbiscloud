import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { fetchLinkedAccountsForDiscord } from "@/lib/orbis-cloud";

export async function GET() {
  const session = await getServerSession(authOptions);
  const accessToken = (session as any)?.accessToken as string | undefined;
  const discordId = (session as any)?.discordId as string | undefined;

  if (!accessToken || !discordId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const accounts = await fetchLinkedAccountsForDiscord(accessToken, discordId);
  return NextResponse.json({ accounts });
}
