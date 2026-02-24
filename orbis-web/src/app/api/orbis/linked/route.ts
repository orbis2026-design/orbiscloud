import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/session";
import { fetchLinkedAccounts } from "@/lib/orbis-cloud";

const requestSchema = z.object({
  discordAccessToken: z.string().min(1),
  expectedDiscordId: z.string().min(1).optional(),
});

export async function POST(req: Request) {
  await requireRole(["EDITOR", "ADMIN"]);

  const json = await req.json().catch(() => null);
  const parsed = requestSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const accounts = await fetchLinkedAccounts(parsed.data);
    return NextResponse.json({ accounts });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to fetch linked accounts" },
      { status: 502 },
    );
  }
}

export async function GET() {
  return NextResponse.json({ accounts: [] });
}
