import { readCart } from "@/lib/cart";
import { getProductByKey } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatOrbs } from "@/lib/orbs";
import { clearCartAction } from "@/app/cart/actions";
import { SmartLink } from "@/components/smart-link";

export default async function CartPage() {
  const store = await getStoreSettings();
  const cart = await readCart();

  const lines = await Promise.all(
    cart.map(async (it) => {
      const p = await getProductByKey(it.key);
      return { it, p };
    }),
  );

  const subtotal = lines.reduce((sum, l) => sum + (l.p ? l.p.orbsPrice * l.it.qty : 0), 0);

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
                    {p ? formatOrbs(p.orbsPrice * it.qty, store.currencySymbol) : "—"}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-white/10 pt-4">
            <div className="text-sm text-white/60">Subtotal</div>
            <div className="text-base font-semibold">
              {formatOrbs(subtotal, store.currencySymbol)}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button disabled={lines.length === 0} onClick={() => {}} className="cursor-not-allowed">
              Checkout (Milestone 4)
            </Button>

            <form action={clearCartAction}>
              <Button type="submit" variant="subtle" disabled={lines.length === 0}>
                Clear cart
              </Button>
            </form>
          </div>

          <div className="text-xs text-white/45">
            Checkout becomes Tebex-backed in Milestone 4 with: receiver confirmation, webhook
            verification, idempotency, and a transaction admin view.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
