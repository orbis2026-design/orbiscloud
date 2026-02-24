import { NextResponse } from "next/server";
import { requireRole } from "@/lib/session";
import { getControlOperabilitySnapshot } from "@/lib/control-secrets";

export async function GET() {
  await requireRole(["ADMIN"]);
  return NextResponse.json({ ok: true, data: getControlOperabilitySnapshot() });
}
