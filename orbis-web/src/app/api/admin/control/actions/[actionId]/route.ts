import { NextResponse } from "next/server";
import { requireRole } from "@/lib/session";
import { getActionSummary } from "@/lib/control-dashboard";

export async function GET(_req: Request, { params }: { params: Promise<{ actionId: string }> }) {
  await requireRole(["ADMIN"]);
  const { actionId } = await params;

  const events = await getActionSummary(actionId);
  return NextResponse.json({ actionId, count: events.length, events });
}
