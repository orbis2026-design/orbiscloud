import { NextResponse } from "next/server";
import { tebexGet } from "@/lib/tebex";

export async function GET(_req: Request, ctx: { params: { ident: string } }) {
  const token = process.env.TEBEX_WEBSTORE_TOKEN!;
  const ident = ctx.params.ident;
  const basket = await tebexGet(token, `/baskets/${encodeURIComponent(ident)}`);
  return NextResponse.json(basket);
}
