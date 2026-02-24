import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";

function prettyJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function extractIdentity(payload: any) {
  const custom =
    payload?.subject?.custom ??
    payload?.subject?.custom_fields ??
    payload?.custom ??
    payload?.custom_fields ??
    {};
  return {
    purchaserDiscordId: String(custom?.purchaser_discord_id || "").trim() || "—",
    purchaserUuid: String(custom?.purchaser_uuid || "").trim() || "—",
    finalizedReceiverIgn: String(custom?.finalized_receiver_ign || "").trim() || "—",
    checkoutReferenceId: String(custom?.checkout_reference_id || "").trim() || "",
  };
}

export default async function TransactionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const event = await prisma.tebexEvent.findUnique({
    where: { id },
    select: {
      id: true,
      idempotencyKey: true,
      eventType: true,
      status: true,
      signature: true,
      rawBody: true,
      payload: true,
      createdAt: true,
      processedAt: true,
    },
  });

  if (!event) return notFound();

  const identity = extractIdentity(event.payload as any);
  const timelineEvents = await prisma.siteEvent.findMany({
    where: {
      type: {
        in: [
          "tebex.checkout.precreate",
          "tebex.checkout.created",
          "tebex.webhook.accepted",
          "tebex.fulfillment.acknowledged",
          "tebex.webhook.rejected",
        ],
      },
    },
    orderBy: { createdAt: "asc" },
    take: 250,
  });

  const fulfillmentTimeline = timelineEvents.filter((evt) => {
    const md = (evt.metadata as any) || {};
    return (
      String(md.eventId || "") === event.id ||
      String(md.idempotencyKey || "") === event.idempotencyKey ||
      (identity.checkoutReferenceId &&
        String(md.checkoutReferenceId || "") === identity.checkoutReferenceId)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-2xl font-semibold">Transaction Event</div>
          <div className="mt-1 text-sm text-white/60">
            Inspect a single Tebex webhook event and raw payload.
          </div>
        </div>
        <SmartLink
          href="/admin/transactions"
          className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/75 hover:bg-white/10"
        >
          Back to Transactions
        </SmartLink>
      </div>

      <Card>
        <CardContent className="space-y-2 text-sm">
          <div>
            <span className="text-white/60">Event ID:</span>{" "}
            <span className="font-mono text-xs">{event.id}</span>
          </div>
          <div>
            <span className="text-white/60">Idempotency Key:</span>{" "}
            <span className="font-mono text-xs">{event.idempotencyKey}</span>
          </div>
          <div>
            <span className="text-white/60">Type:</span> {event.eventType}
          </div>
          <div>
            <span className="text-white/60">Status:</span> {event.status}
          </div>
          <div>
            <span className="text-white/60">Purchaser Discord:</span>{" "}
            <span className="font-mono text-xs">{identity.purchaserDiscordId}</span>
          </div>
          <div>
            <span className="text-white/60">Purchaser UUID:</span>{" "}
            <span className="font-mono text-xs">{identity.purchaserUuid}</span>
          </div>
          <div>
            <span className="text-white/60">Final receiver IGN:</span>{" "}
            <span className="font-mono text-xs">{identity.finalizedReceiverIgn}</span>
          </div>
          <div>
            <span className="text-white/60">Checkout reference:</span>{" "}
            <span className="font-mono text-xs">{identity.checkoutReferenceId || "—"}</span>
          </div>
          <div>
            <span className="text-white/60">Created:</span>{" "}
            {new Date(event.createdAt).toLocaleString()}
          </div>
          <div>
            <span className="text-white/60">Processed:</span>{" "}
            {event.processedAt ? new Date(event.processedAt).toLocaleString() : "—"}
          </div>
          <div>
            <span className="text-white/60">Signature:</span>{" "}
            <span className="break-all font-mono text-xs">{event.signature ?? "(none)"}</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2">
          <div className="text-sm font-semibold text-white/85">Fulfillment status timeline</div>
          {fulfillmentTimeline.length ? (
            <div className="space-y-2">
              {fulfillmentTimeline.map((evt) => (
                <div
                  key={evt.id}
                  className="rounded-xl border border-white/10 bg-black/20 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-medium text-white/80">{evt.type}</div>
                    <div className="text-white/50">{new Date(evt.createdAt).toLocaleString()}</div>
                  </div>
                  <pre className="mt-2 max-h-44 overflow-auto rounded-lg border border-white/10 bg-black/30 p-2 text-[11px] text-white/70">
                    {prettyJson(evt.metadata)}
                  </pre>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-white/55">
              No matching timeline events found for this transaction yet.
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2">
          <div className="text-sm font-semibold text-white/85">Parsed payload</div>
          <pre className="max-h-[420px] overflow-auto rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-white/75">
            {prettyJson(event.payload)}
          </pre>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2">
          <div className="text-sm font-semibold text-white/85">Raw body</div>
          <pre className="max-h-[260px] overflow-auto rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-white/75">
            {event.rawBody}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
