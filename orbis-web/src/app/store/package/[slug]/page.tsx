import { notFound } from "next/navigation";
import { getProductByKey } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { formatOrbs } from "@/lib/orbs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SmartLink } from "@/components/smart-link";

export default async function StorePackagePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProductByKey(slug);
  if (!product) notFound();

  const store = await getStoreSettings();
  const keyDeliverables = product.lore.slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{product.title}</h1>
          <p className="text-sm text-white/60">Package details and checkout trust information.</p>
        </div>
        <SmartLink href={`/store/category/${product.category}`} className="text-sm text-white/60 underline decoration-white/20">
          Back to category
        </SmartLink>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-wide text-white/50">Price</div>
              <div className="text-2xl font-semibold">{formatOrbs(product.orbsPrice, store.currencySymbol)}</div>
            </div>
            <Button className="cursor-not-allowed" disabled>
              Tebex Checkout
            </Button>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/20 p-4">
            <div className="text-sm font-semibold text-white/85">What you get</div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-white/70">
              {keyDeliverables.length > 0 ? keyDeliverables.map((line, i) => <li key={i}>{line}</li>) : <li>Package perks as listed at checkout.</li>}
            </ul>
          </div>

          <div className="grid gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/70 md:grid-cols-3">
            <div>Secure checkout by Tebex</div>
            <div>Typical delivery: instant to a few minutes</div>
            <div>
              Need help? <SmartLink href="/support" className="underline decoration-white/25">Support</SmartLink>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
