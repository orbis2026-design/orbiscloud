import { cookies } from "next/headers";
import { readCart } from "@/lib/cart";
import { getProductByKey } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatFiat } from "@/lib/currency";
import { clearCartAction } from "@/app/cart/actions";
import { ClearCartOnSuccess } from "@/components/clear-cart-on-success";
import { createTebexCheckoutAction } from "@/app/store/actions";
import { SmartLink } from "@/components/smart-link";

function asOne(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) || "";
}

export default async function CartPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const store = await getStoreSettings();
  const jar = await cookies();
  const checkoutState = asOne(sp.checkout).toLowerCase();
  const referenceId = asOne(sp.ref) || jar.get("orbis_checkout_ref")?.value || "";
  const supportHref = `/support${referenceId ? `?ref=${encodeURIComponent(referenceId)}` : ""}`;
  const cart = await readCart();

  let ackCandidates: Array<{ metadata: unknown }> = [];
  if (referenceId) {
    try {
      ackCandidates = await prisma.siteEvent.findMany({
        where: { type: "tebex.fulfillment.acknowledged" },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { metadata: true },
      });
    } catch {
      ackCandidates = [];
    }
  }
  const ackMatchesReference = ackCandidates.some(
    (evt) => String((evt.metadata as any)?.checkoutReferenceId || "") === referenceId,
  );
  const checkoutPhase =
    checkoutState === "success"
      ? ackMatchesReference
        ? "ack"
        : "pending"
      : checkoutState === "cancelled"
        ? "cancelled"
        : checkoutState
          ? "failure"
          : "none";

  const lines = await Promise.all(
    cart.map(async (it) => {
      const p = await getProductByKey(it.key);
      return { it, p };
    }),
  );

  const activeCurrencyCode = jar.get("orbis_currency")?.value || store.currencyCode || "USD";
  const subtotal = lines.reduce((sum, l) => sum + (l.p ? l.p.orbsPrice * l.it.qty : 0), 0);
  const linesJson = JSON.stringify(
    lines
      .filter((line) => line.p?.tebexPackageId)
      .map((line) => ({ key: line.it.key, qty: line.it.qty })),
  );

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-2xl font-semibold">Cart</div>
          <div className="mt-1 text-sm text-white/60">Bundle items before checkout.</div>
        </div>
        <SmartLink href="/store" className="text-sm text-white/60 underline decoration-white/20">
          Continue shopping
        </SmartLink>
      </div>

      <Card>
        <CardContent className="space-y-4">
          {checkoutPhase !== "none" ? (
            <div className="rounded-xl border border-white/10 bg-black/20 p-4 text-sm">
              {checkoutPhase === "pending" ? (
                <>
                  <div className="font-semibold text-emerald-300">
                    Payment received · pending validation
                  </div>
                  <div className="mt-1 text-white/70">
                    We received your Tebex return and are waiting for webhook verification. Your
                    delivery is usually acknowledged quickly.
                  </div>
                </>
              ) : checkoutPhase === "ack" ? (
                <>
                  <div className="font-semibold text-emerald-300">Success acknowledged</div>
                  <div className="mt-1 text-white/70">
                    Purchase validation is complete and fulfillment has been acknowledged. If
                    delivery is delayed, contact support with your reference.
                  </div>
                </>
              ) : checkoutPhase === "cancelled" ? (
                <>
                  <div className="font-semibold text-amber-300">Payment was cancelled</div>
                  <div className="mt-1 text-white/70">
                    Your payment was cancelled before completion. Your cart has been saved, so you
                    can resume checkout at any time.
                  </div>
                </>
              ) : (
                <>
                  <div className="font-semibold text-amber-300">
                    Checkout needs support follow-up
                  </div>
                  <div className="mt-1 text-white/70">
                    We could not confirm a completed delivery signal yet. Please contact support and
                    include your reference so the team can escalate.
                  </div>
                </>
              )}
              {(checkoutPhase === "pending" || checkoutPhase === "ack") ? (
                <ClearCartOnSuccess />
              ) : null}
              <div className="mt-2 text-xs text-white/60">
                Reference ID:{" "}
                <span className="font-mono text-white/80">{referenceId || "pending"}</span>
              </div>
              <div className="mt-2">
                <SmartLink
                  href={supportHref}
                  className="text-xs text-white/80 underline decoration-white/30"
                >
                  Contact support
                </SmartLink>
              </div>
            </div>
          ) : null}

          {lines.length === 0 ? (
            <div className="text-sm text-white/60">Your cart is empty.</div>
          ) : (
            <div className="space-y-3">
              {lines.map(({ it, p }) => (
                <div
                  key={it.key}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-semibold">{p?.title ?? it.key}</div>
                    <div className="text-xs text-white/55">Qty: {it.qty}</div>
                  </div>
                  <div className="text-sm font-semibold">
                    {p ? formatFiat(p.orbsPrice * it.qty, activeCurrencyCode) : "—"}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-white/10 pt-4">
            <div className="text-sm text-white/60">Subtotal</div>
            <div className="text-base font-semibold">
              {formatFiat(subtotal, activeCurrencyCode)}
            </div>
          </div>

          <form
            action={createTebexCheckoutAction}
            className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-4"
          >
            <input type="hidden" name="linesJson" value={linesJson} />
            <div>
              <label className="mb-1 block text-xs uppercase tracking-wide text-white/50">
                Final receiver IGN
              </label>
              <input
                required
                name="receiverIgn"
                minLength={3}
                maxLength={16}
                pattern="[A-Za-z0-9_]{3,16}"
                className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none ring-0"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-wide text-white/50">
                Gift IGN (optional)
              </label>
              <input
                name="giftIgn"
                minLength={3}
                maxLength={16}
                pattern="[A-Za-z0-9_]{3,16}"
                className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none ring-0"
              />
            </div>
            <Button type="submit" disabled={lines.length === 0}>
              Tebex Checkout
            </Button>
          </form>

          <div className="flex flex-wrap gap-2">
            <form action={clearCartAction}>
              <Button type="submit" variant="subtle" disabled={lines.length === 0}>
                Clear cart
              </Button>
            </form>
          </div>

          <div className="text-xs text-white/45">
            Checkout uses receiver IGN identity, verified webhook processing, and audited transaction records.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
