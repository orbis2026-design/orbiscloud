import { NextResponse } from "next/server";
import { requireRole } from "@/lib/session";
import { generateTraceId, getNodeSummary } from "@/lib/control-dashboard";

export async function GET(_req: Request, { params }: { params: Promise<{ nodeId: string }> }) {
  await requireRole(["ADMIN"]);
  const { nodeId } = await params;

  const traceId = generateTraceId("node");
  const data = await getNodeSummary({ nodeId, traceId });
  if (!data) return NextResponse.json({ error: "Node not found" }, { status: 404 });

  return NextResponse.json({ traceId, ...data });
}
