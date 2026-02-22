import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyTebexSignature } from "@/lib/tebex/webhook";

function signatureFromHeaders(req: Request): string | null {
  return req.headers.get("x-signature") || req.headers.get("X-Signature") || req.headers.get("x-tebex-signature");
}

function deriveIdempotencyKey(payload: any, rawBody: string): string {
  const preferred = String(payload?.id || payload?.event_id || payload?.transaction_id || "").trim();
  if (preferred) return preferred;
  return rawBody;
}

function deriveEventType(payload: any): string {
  return String(payload?.type || payload?.event_type || payload?.event || "unknown");
}

export async function POST(req: Request) {
  const secret = process.env.TEBEX_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Webhook secret is not configured" }, { status: 500 });
  }

  const rawBody = await req.text();
  const sig = signatureFromHeaders(req);

  if (!verifyTebexSignature(rawBody, secret, sig)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: any = null;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const idempotencyKey = deriveIdempotencyKey(payload, rawBody);
  const eventType = deriveEventType(payload);

  const existing = await prisma.tebexEvent.findUnique({ where: { idempotencyKey } });
  if (existing) {
    return NextResponse.json({ ok: true, duplicate: true, id: existing.id });
  }

  const row = await prisma.tebexEvent.create({
    data: {
      idempotencyKey,
      eventType,
      payload,
      rawBody,
      signature: sig ?? undefined,
      status: "RECEIVED",
    },
    select: { id: true },
  });

  return NextResponse.json({ ok: true, id: row.id });
}
