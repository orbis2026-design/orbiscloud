import { NextResponse } from "next/server";
import { getSiteConfig } from "@/lib/site-config";

export const runtime = "nodejs";

export async function GET() {
  const cfg = await getSiteConfig();
  return NextResponse.json(cfg);
}
