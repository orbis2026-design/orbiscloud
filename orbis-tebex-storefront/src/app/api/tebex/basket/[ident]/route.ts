import { NextResponse } from "next/server";
import { tebexGet } from "@/lib/tebex";

// Next.js 15+: dynamic route params are provided as a Promise and must be awaited.
export async function GET(_req: Request, { params }: { params: Promise<{ ident: string }> }) {
  const token = process.env.TEBEX_WEBSTORE_TOKEN!;
  const { ident } = await params;
  const basket = await tebexGet(token, `/baskets/${encodeURIComponent(ident)}`);
  return NextResponse.json(basket);
}
