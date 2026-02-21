import { NextResponse } from "next/server";
import { tebexPost } from "@/lib/tebex";

export async function POST(req: Request, ctx: { params: { ident: string } }) {
  const token = process.env.TEBEX_WEBSTORE_TOKEN!;
  const ident = ctx.params.ident;
  const { packageId } = await req.json();

  if (!packageId) {
    return NextResponse.json({ error: "packageId is required" }, { status: 400 });
  }

  const out = await tebexPost(token, `/baskets/${encodeURIComponent(ident)}/packages/remove`, {
    package_id: String(packageId),
  });

  return NextResponse.json(out);
}
