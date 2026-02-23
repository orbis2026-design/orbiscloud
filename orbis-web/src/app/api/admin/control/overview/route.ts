import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { requireRole } from "@/lib/session";
import { generateTraceId, getOperationalOverview } from "@/lib/control-dashboard";

export async function GET() {
  await requireRole(["ADMIN"]);
  const session = await auth();
  const accessToken = session?.accessToken?.trim();
  if (!accessToken) return NextResponse.json({ error: "Missing Discord access token" }, { status: 401 });

  const traceId = generateTraceId("overview");
  const data = await getOperationalOverview({ accessToken, traceId });
  return NextResponse.json({ traceId, ...data });
}
