import { NextResponse } from "next/server";
import { getSiteConfig } from "@/lib/site-config";

export const runtime = "nodejs";

export async function GET() {
  const cfg = await getSiteConfig();
  return NextResponse.json({
    ok: true,
    brand: cfg.brand?.name,
    hasTebexToken: Boolean(process.env.TEBEX_WEBSTORE_TOKEN),
    ts: Date.now(),
  });
}
