import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";

function asOne(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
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
  };
}

export default async function AdminTransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const status = (asOne(sp.status) || "ALL").toUpperCase();

  const where: Prisma.TebexEventWhereInput =
    status === "ALL"
      ? {}
      : status === "RECEIVED" || status === "PROCESSED" || status === "FAILED"
        ? { status }
        : {};

  const events = await prisma.tebexEvent.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      idempotencyKey: true,
      eventType: true,
      status: true,
      payload: true,
      createdAt: true,
      processedAt: true,
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Transactions</div>
        <div className="mt-1 text-sm text-white/60">
          Tebex webhook events with idempotency tracking.
        </div>
      </div>

      <Card>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {(["ALL", "RECEIVED", "PROCESSED", "FAILED"] as const).map((s) => (
              <SmartLink
                key={s}
                href={s === "ALL" ? "/admin/transactions" : `/admin/transactions?status=${s}`}
                className={`rounded-xl border px-3 py-2 text-xs ${
                  status === s
                    ? "border-white/25 bg-white/15 text-white"
                    : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10"
                }`}
              >
                {s}
              </SmartLink>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2">
          {events.length ? (
            events.map((e) => {
              const id = extractIdentity(e.payload as any);
              return (
                <SmartLink
                  key={e.id}
                  href={`/admin/transactions/${e.id}`}
                  className="block rounded-xl border border-white/10 bg-black/20 px-4 py-3 hover:bg-black/30"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-mono text-xs text-white/60">{e.idempotencyKey}</div>
                    <div className="text-xs text-white/45">
                      {new Date(e.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="mt-1 text-sm text-white/80">{e.eventType}</div>
                  <div className="mt-1 text-xs text-white/55">
                    Status: {e.status}
                    {e.processedAt
                      ? ` · Processed ${new Date(e.processedAt).toLocaleString()}`
                      : ""}
                  </div>
                  <div className="mt-1 text-xs text-white/50">
                    Discord: {id.purchaserDiscordId} · UUID: {id.purchaserUuid} · Receiver IGN:{" "}
                    {id.finalizedReceiverIgn}
                  </div>
                  <div className="mt-1 text-xs text-white/45">
                    Fulfillment timeline: RECEIVED{e.processedAt ? " → PROCESSED" : " → pending"}
                  </div>
                </SmartLink>
              );
            })
          ) : (
            <div className="text-sm text-white/60">No Tebex events yet.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
