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

export async function GET() {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.res;

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const files = await fs.readdir(UPLOAD_DIR).catch(() => [] as string[]);
  const items = await Promise.all(
    files
      .filter((f) => !f.startsWith("."))
      .map(async (name) => {
        const stat = await fs.stat(path.join(UPLOAD_DIR, name)).catch(() => null);
        return {
          name,
          url: `/uploads/${encodeURIComponent(name)}`,
          size: stat?.size ?? 0,
          mtimeMs: stat?.mtimeMs ?? 0,
        };
      })
  );

  items.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return NextResponse.json({ ok: true, items });
}

export async function POST(req: Request) {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.res;

  const form = await req.formData();
  const file = form.get("file");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "missing_file" }, { status: 400 });
  }

  const rawName = (file.name || "upload").replace(/[^a-zA-Z0-9._-]/g, "_");
  const ext = rawName.split(".").pop()?.toLowerCase() ?? "";
  const allowed = new Set(["png", "jpg", "jpeg", "webp", "gif", "svg"]);
  if (!allowed.has(ext)) {
    return NextResponse.json({ ok: false, error: "unsupported_type" }, { status: 400 });
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const stamp = Date.now();
  const name = `${stamp}_${rawName}`;
  const out = path.join(UPLOAD_DIR, name);
  const buf = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(out, buf);

  return NextResponse.json({ ok: true, name, url: `/uploads/${encodeURIComponent(name)}` });
}
