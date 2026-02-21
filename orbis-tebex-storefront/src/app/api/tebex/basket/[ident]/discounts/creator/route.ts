import { NextResponse } from "next/server";
import { tebexPost } from "@/lib/tebex";

// Next.js 15+: dynamic route params are provided as a Promise and must be awaited.
export async function POST(req: Request, { params }: { params: Promise<{ ident: string }> }) {
  const token = process.env.TEBEX_WEBSTORE_TOKEN!;
  const { ident } = await params;
  const { code } = await req.json();

  if (!code || typeof code !== "string") {
    return NextResponse.json({ error: "code is required" }, { status: 400 });
  }

  const out = await tebexPost(token, `/baskets/${encodeURIComponent(ident)}/creator-codes`, { creator_code: code });
  return NextResponse.json(out);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ ident: string }> }) {
  const token = process.env.TEBEX_WEBSTORE_TOKEN!;
  const { ident } = await params;

  await tebexPost(token, `/baskets/${encodeURIComponent(ident)}/creator-codes/remove`, {});
  return NextResponse.json({ ok: true });
}
