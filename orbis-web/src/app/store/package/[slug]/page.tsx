import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { createTebexCheckoutAction } from "@/app/store/actions";
import { getProductByKey } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { formatFiat } from "@/lib/currency";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SmartLink } from "@/components/smart-link";

export default async function StorePackagePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProductByKey(slug);
  if (!product) notFound();

  const session = await auth();
  const store = await getStoreSettings();
  const keyDeliverables = product.lore.slice(0, 3);
  const linesJson = JSON.stringify([{ key: product.key, qty: 1 }]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{product.title}</h1>
          <p className="text-sm text-white/60">Package details and checkout trust information.</p>
        </div>
        <SmartLink
          href={`/store/category/${product.category}`}
          className="text-sm text-white/60 underline decoration-white/20"
        >
          Back to category
        </SmartLink>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-wide text-white/50">Price</div>
              <div className="text-2xl font-semibold">
                {formatFiat(product.orbsPrice, store.currencyCode ?? "USD")}
              </div>
            </div>
          </div>

          {session?.user ? (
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
                  placeholder="Receiver username"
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
                  placeholder="Gift recipient username"
                  className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none ring-0"
                />
              </div>
              <Button type="submit">Tebex Checkout</Button>
            </form>
          ) : (
            <div className="rounded-xl border border-white/10 bg-black/20 p-4 text-sm text-white/70">
              <SmartLink href="/login" className="underline decoration-white/25">
                Sign in
              </SmartLink>{" "}
              to create a Tebex checkout session.
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-black/20 p-4">
            <div className="text-sm font-semibold text-white/85">What you get</div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-white/70">
              {keyDeliverables.length > 0 ? (
                keyDeliverables.map((line, i) => <li key={i}>{line}</li>)
              ) : (
                <li>Package perks as listed at checkout.</li>
              )}
            </ul>
          </div>

          <div className="grid gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/70 md:grid-cols-3">
            <div>Secure checkout by Tebex</div>
            <div>Typical delivery: instant to a few minutes</div>
            <div>
              Need help?{" "}
              <SmartLink href="/support" className="underline decoration-white/25">
                Support
              </SmartLink>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
