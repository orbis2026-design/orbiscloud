import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { requireRole } from "@/lib/session";
import { auditLog } from "@/lib/audit";
import { assertDestructiveControls, buildControlAuditMetadata, callControlAgent } from "@/lib/orbis-control";

type Params = { params: Promise<{ host: string; name: string; action: string }> };

async function handle(req: Request, params: { host: string; name: string; action: string }) {
  const session = await requireRole(["ADMIN"]);
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  const userAgent = h.get("user-agent") || null;

  const action = params.action as "status" | "restart" | "stop" | "disable";

  try {
    assertDestructiveControls({
      action,
      stepUpToken: req.headers.get("x-orbis-step-up-token"),
      stepUpAt: req.headers.get("x-orbis-step-up-at"),
      confirmationToken: req.headers.get("x-orbis-confirmation-token"),
      breakGlassToken: req.headers.get("x-orbis-break-glass-token"),
      breakGlassExpiresAt: req.headers.get("x-orbis-break-glass-expires-at"),
    });

    const data = await callControlAgent({
      host: params.host,
      service: params.name,
      action,
    });
    await auditLog({
      actorUserId: session.user?.id ?? null,
      actorEmail: session.user?.email ?? null,
      action: "admin.control.service.action",
      targetType: "service",
      targetId: `${params.host}:${params.name}`,
      metadata: buildControlAuditMetadata({ host: params.host, service: params.name, action, ok: true }),
      ip,
      userAgent,
    });

    return NextResponse.json({ ok: true, data });
  } catch (error: any) {
    await auditLog({
      actorUserId: session.user?.id ?? null,
      actorEmail: session.user?.email ?? null,
      action: "admin.control.service.action",
      targetType: "service",
      targetId: `${params.host}:${params.name}`,
      metadata: buildControlAuditMetadata({
        host: params.host,
        service: params.name,
        action,
        ok: false,
        error: error?.message ?? "Control request failed",
      }),
      ip,
      userAgent,
    });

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
