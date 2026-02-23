import { NextResponse } from "next/server";
import { requireRole } from "@/lib/session";
import { assertDestructiveControls, callControlAgent } from "@/lib/orbis-control";

type Params = { params: Promise<{ host: string; name: string; action: string }> };

async function handle(req: Request, params: { host: string; name: string; action: string }) {
  await requireRole(["ADMIN"]);

  const action = params.action as "status" | "restart" | "stop" | "disable";

  try {
    assertDestructiveControls({
      action,
      stepUpToken: req.headers.get("x-orbis-step-up-token"),
      stepUpAt: req.headers.get("x-orbis-step-up-at"),
      confirmationToken: req.headers.get("x-orbis-confirmation-token"),
    });

    const data = await callControlAgent({
      host: params.host,
      service: params.name,
      action,
    });
    return NextResponse.json({ ok: true, data });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error?.message ?? "Control request failed" }, { status: 400 });
  }
}

export async function GET(req: Request, { params }: Params) {
  const p = await params;
  if (p.action !== "status") {
    return NextResponse.json({ ok: false, error: "Only status is allowed via GET" }, { status: 405 });
  }
  return handle(req, p);
}

export async function POST(req: Request, { params }: Params) {
  const p = await params;
  return handle(req, p);
}
