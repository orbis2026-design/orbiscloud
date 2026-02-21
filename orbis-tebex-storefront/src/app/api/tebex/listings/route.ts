import { NextResponse } from "next/server";
import { tebexGetCached } from "@/lib/tebex";

export async function GET() {
  const token = process.env.TEBEX_WEBSTORE_TOKEN!;
  // Includes packages in each category; cached briefly to keep storefront snappy.
  const data = await tebexGetCached(token, "/categories?includePackages=1", 90);
  return NextResponse.json(data);
}
