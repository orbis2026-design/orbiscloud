import type { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyTebexSignature } from "@/lib/tebex/webhook";
import { generateTraceId } from "@/lib/control-dashboard";

/**
 * Returns a set of allowed client IPs parsed from `TEBEX_ALLOWED_IPS`.
 * Format: comma-separated plain IP addresses (e.g. "1.2.3.4,5.6.7.8").
 * When the variable is unset or empty, all IPs are permitted.
 */
function getAllowedIps(): Set<string> | null {
  const raw = process.env.TEBEX_ALLOWED_IPS?.trim();
  if (!raw) return null;
  const ips = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return ips.length > 0 ? new Set(ips) : null;
}

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function isIpAllowed(clientIp: string, allowlist: Set<string>): boolean {
  return allowlist.has(clientIp);
}

function signatureFromHeaders(req: Request): string | null {
  return (
    req.headers.get("x-signature") ||
    req.headers.get("X-Signature") ||
    req.headers.get("x-tebex-signature")
  );
}

function deriveIdempotencyKey(payload: any, rawBody: string): string {
  const preferred = String(
    payload?.id || payload?.event_id || payload?.transaction_id || "",
  ).trim();
  if (preferred) return preferred;
  return rawBody;
}

function deriveEventType(payload: any): string {
  return String(payload?.type || payload?.event_type || payload?.event || "unknown");
}

function finalizedReceiverIgn(payload: any): string | null {
  const custom =
    payload?.subject?.custom ??
    payload?.subject?.custom_fields ??
    payload?.custom ??
    payload?.custom_fields ??
    {};
  const value = String(custom?.finalized_receiver_ign || "").trim();
  return value || null;
}

function checkoutReferenceId(payload: any): string | null {
  const custom =
    payload?.subject?.custom ??
    payload?.subject?.custom_fields ??
    payload?.custom ??
    payload?.custom_fields ??
    {};
  const value = String(custom?.checkout_reference_id || "").trim();
  return value || null;
}

function transactionMetadata(payload: any): {
  basketIdent: string | null;
  transactionId: string | null;
} {
  const subject = payload?.subject ?? {};
  const basketIdent = String(
    subject?.basket?.ident ||
      subject?.basket_ident ||
      payload?.basket?.ident ||
      payload?.basket_ident ||
      "",
  ).trim();
  const transactionId = String(
    subject?.transaction_id || payload?.transaction_id || payload?.id || payload?.event_id || "",
  ).trim();

  return {
    basketIdent: basketIdent || null,
    transactionId: transactionId || null,
  };
}

async function logWebhookEvent(type: string, metadata: Prisma.InputJsonObject) {
  await prisma.siteEvent.create({ data: { type, metadata } });
}

export async function POST(req: NextRequest) {
  const traceId = generateTraceId("tebex");

  // IP allowlist check
  const allowlist = getAllowedIps();
  if (allowlist) {
    const clientIp = getClientIp(req);
    if (!isIpAllowed(clientIp, allowlist)) {
      await logWebhookEvent("tebex.webhook.rejected", {
        traceId,
        reason: "ip_not_allowed",
        clientIp,
      });
      return NextResponse.json({ error: "Forbidden", traceId }, { status: 403 });
    }
  }

  const secret = process.env.TEBEX_WEBHOOK_SECRET;
  if (!secret) {
    await logWebhookEvent("tebex.webhook.rejected", { traceId, reason: "secret_not_configured" });
    return NextResponse.json(
      { error: "Webhook secret is not configured", traceId },
      { status: 500 },
    );
  }

  const rawBody = await req.text();
  const sig = signatureFromHeaders(req);

  if (!verifyTebexSignature(rawBody, secret, sig)) {
    await logWebhookEvent("tebex.webhook.rejected", {
      traceId,
      reason: "signature_invalid",
      signaturePresent: Boolean(sig),
    });
    return NextResponse.json({ error: "Invalid signature", traceId }, { status: 401 });
  }

  let payload: any = null;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    await logWebhookEvent("tebex.webhook.rejected", { traceId, reason: "invalid_json" });
    return NextResponse.json({ error: "Invalid JSON", traceId }, { status: 400 });
  }

  const finalizedIgn = finalizedReceiverIgn(payload);
  const referenceId = checkoutReferenceId(payload);
  const txMeta = transactionMetadata(payload);
  if (!finalizedIgn) {
    await logWebhookEvent("tebex.webhook.rejected", {
      traceId,
      reason: "missing_finalized_receiver_ign",
      checkoutReferenceId: referenceId,
      basketIdent: txMeta.basketIdent,
      transactionId: txMeta.transactionId,
    });
    return NextResponse.json({ error: "Missing finalized receiver IGN", traceId }, { status: 400 });
  }

  const idempotencyKey = deriveIdempotencyKey(payload, rawBody);
  const eventType = deriveEventType(payload);

  if (eventType === "payment.completed" && !referenceId) {
    await logWebhookEvent("tebex.webhook.rejected", {
      traceId,
      reason: "missing_checkout_reference_id",
      eventType,
      finalizedIgn,
      basketIdent: txMeta.basketIdent,
      transactionId: txMeta.transactionId,
    });
    return NextResponse.json(
      { error: "Missing checkout_reference_id for payment.completed", traceId },
      { status: 400 },
    );
  }

  const existing = await prisma.tebexEvent.findUnique({ where: { idempotencyKey } });
  if (existing) {
    await logWebhookEvent("tebex.webhook.accepted", {
      traceId,
      duplicate: true,
      eventType,
      idempotencyKey,
      eventId: existing.id,
      finalizedIgn,
      checkoutReferenceId: referenceId,
      basketIdent: txMeta.basketIdent,
      transactionId: txMeta.transactionId,
    });
    return NextResponse.json({ ok: true, duplicate: true, id: existing.id, traceId });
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

  await prisma.tebexEvent.update({
    where: { id: row.id },
    data: {
      status: "PROCESSED",
      processedAt: new Date(),
    },
  });

  if (eventType === "payment.completed") {
    await logWebhookEvent("tebex.fulfillment.acknowledged", {
      traceId,
      eventId: row.id,
      idempotencyKey,
      eventType,
      finalizedIgn,
      checkoutReferenceId: referenceId,
      basketIdent: txMeta.basketIdent,
      transactionId: txMeta.transactionId,
    });
  }

  await logWebhookEvent("tebex.webhook.accepted", {
    traceId,
    duplicate: false,
    eventType,
    idempotencyKey,
    eventId: row.id,
    finalizedIgn,
    checkoutReferenceId: referenceId,
    basketIdent: txMeta.basketIdent,
    transactionId: txMeta.transactionId,
  });

  return NextResponse.json({ ok: true, id: row.id, traceId });
}
