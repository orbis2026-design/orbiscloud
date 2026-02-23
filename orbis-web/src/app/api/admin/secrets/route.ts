import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/session";
import { auditLog } from "@/lib/audit";
import { listVaultSecrets, upsertVaultSecret } from "@/lib/vault";

const postSchema = z.object({
  name: z.string().min(1),
  plaintext: z.string().min(1),
  scope: z.string().min(1),
  status: z.enum(["ACTIVE", "DISABLED", "REVOKED"]).optional(),
});

function correlationIdFrom(req: Request): string {
  return req.headers.get("x-correlation-id")?.trim() || crypto.randomUUID();
}

export async function GET(req: Request) {
  try {
    await requireRole(["ADMIN"]);
    const url = new URL(req.url);
    const scope = url.searchParams.get("scope") ?? undefined;
    const data = await listVaultSecrets(scope);
    const correlationId = correlationIdFrom(req);

    return NextResponse.json({ correlationId, data });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? "Failed to list secrets" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const correlationId = correlationIdFrom(req);
    const body = await req.json();
    const parsed = postSchema.parse(body);

    const record = await upsertVaultSecret({
      name: parsed.name,
      plaintext: parsed.plaintext,
      scope: parsed.scope,
      updatedBy: session.user!.id,
      status: parsed.status,
    });

    await auditLog({
      actorUserId: session.user!.id,
      actorEmail: session.user!.email ?? null,
      action: "admin.secret.upsert",
      targetType: "secret_record",
      targetId: record.id,
      metadata: {
        correlationId,
        name: record.name,
        scope: record.scope,
        keyVersion: record.keyVersion,
        status: record.status,
        checksum: record.checksum,
      },
    });

    return NextResponse.json({
      correlationId,
      data: {
        id: record.id,
        name: record.name,
        scope: record.scope,
        keyVersion: record.keyVersion,
        status: record.status,
        updatedAt: record.updatedAt,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? "Failed to store secret" }, { status: 500 });
  }
}
