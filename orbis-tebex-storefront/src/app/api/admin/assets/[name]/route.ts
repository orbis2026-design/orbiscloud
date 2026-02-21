import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdminDiscordId } from "@/lib/admin";

export const runtime = "nodejs";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

async function requireAdmin() {
  const session = await getServerSession(authOptions);
  const discordId = (session as any)?.discordId as string | undefined;

  if (!session) {
    return { ok: false as const, res: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }
  if (!isAdminDiscordId(discordId)) {
    return { ok: false as const, res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  return { ok: true as const };
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.res;

  const { name } = await params;
  const safe = name.replace(/[^a-zA-Z0-9._-]/g, "");
  if (!safe) {
    return NextResponse.json({ ok: false, error: "bad_name" }, { status: 400 });
  }
  const p = path.join(UPLOAD_DIR, safe);
  await fs.unlink(p).catch(() => null);
  return NextResponse.json({ ok: true });
}
