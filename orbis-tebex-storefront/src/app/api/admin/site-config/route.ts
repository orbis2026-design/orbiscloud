import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdminDiscordId } from "@/lib/admin";
import { getSiteConfig, setSiteConfig } from "@/lib/site-config";

export const runtime = "nodejs";

async function requireAdmin() {
  const session = await getServerSession(authOptions);
  const discordId = (session as any)?.discordId as string | undefined;

  if (!session) {
    return { ok: false as const, res: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }

  if (!isAdminDiscordId(discordId)) {
    return { ok: false as const, res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }

  return { ok: true as const, discordId };
}

export async function GET() {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.res;

  const cfg = await getSiteConfig();
  return NextResponse.json(cfg);
}

export async function PUT(req: Request) {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.res;

  const url = new URL(req.url);
  const dryRun = url.searchParams.get("dryRun") === "1";

  const body = await req.json();

  if (dryRun) {
    // Validate only (no write)
    // setSiteConfig performs schema validation internally; emulate it by calling getSiteConfig merge.
    // We expose only a simple ok/error response.
    try {
      await setSiteConfig(body, { dryRun: true });
      return NextResponse.json({ ok: true, dryRun: true });
    } catch (e: any) {
      return NextResponse.json({ ok: false, error: e?.message ?? "invalid" }, { status: 400 });
    }
  }

  const saved = await setSiteConfig(body);
  return NextResponse.json({ ok: true, saved });
}
