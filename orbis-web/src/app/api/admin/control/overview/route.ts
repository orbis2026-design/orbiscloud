import { NextResponse } from "next/server";
import { requireRole } from "@/lib/session";
import { generateTraceId, getOperationalOverview } from "@/lib/control-dashboard";

export async function GET() {
  await requireRole(["ADMIN"]);
  const traceId = generateTraceId("overview");
  const data = await getOperationalOverview({ traceId });
  return NextResponse.json({ traceId, ...data });
}
