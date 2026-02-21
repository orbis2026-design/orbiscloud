import { NextResponse } from "next/server";
import { tebexPost } from "@/lib/tebex";

// Next.js 15+: dynamic route params are provided as a Promise and must be awaited.
export async function POST(req: Request, { params }: { params: Promise<{ ident: string }> }) {
  const token = process.env.TEBEX_WEBSTORE_TOKEN!;
  const { ident } = await params;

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
