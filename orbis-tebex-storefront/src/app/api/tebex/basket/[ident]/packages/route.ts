import { NextResponse } from "next/server";
import { tebexPost } from "@/lib/tebex";

export async function POST(req: Request, ctx: { params: { ident: string } }) {
  const token = process.env.TEBEX_WEBSTORE_TOKEN!;
  const ident = ctx.params.ident;

  const { packageId, quantity, serverId } = await req.json();

  if (!packageId) {
    return NextResponse.json({ error: "packageId is required" }, { status: 400 });
  }

  const body = {
    package_id: String(packageId),
    quantity: Number(quantity ?? 1),
    variable_data: {
      ...(serverId ? { server_id: String(serverId) } : {}),
    },
  };

  const out = await tebexPost(token, `/baskets/${encodeURIComponent(ident)}/packages`, body);
  return NextResponse.json(out);
}
