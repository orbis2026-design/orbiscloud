import { NextResponse } from "next/server";
import { tebexPost } from "@/lib/tebex";

// Next.js 15+: dynamic route params are provided as a Promise and must be awaited.
export async function POST(req: Request, { params }: { params: Promise<{ ident: string }> }) {
  const token = process.env.TEBEX_WEBSTORE_TOKEN!;
  const { ident } = await params;
  const { packageId } = await req.json();

  if (!packageId) {
    return NextResponse.json({ error: "packageId is required" }, { status: 400 });
  }

  const out = await tebexPost(token, `/baskets/${encodeURIComponent(ident)}/packages/remove`, {
    package_id: String(packageId),
  });

  return NextResponse.json(out);
}
