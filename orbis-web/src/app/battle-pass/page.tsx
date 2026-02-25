import { getProductByKey } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Lore } from "@/components/lore";
import { formatFiat } from "@/lib/currency";

export default async function BattlePassPage() {
  const store = await getStoreSettings();
  const p = await getProductByKey("battle_pass_monthly");

  if (!p) {
    return <div className="text-sm text-white/70">Battle Pass is not configured yet.</div>;
  }

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden border-amber-300/40 bg-gradient-to-br from-amber-300/25 via-orange-400/20 to-fuchsia-500/20">
        <CardContent className="space-y-6 p-6 md:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-3xl font-semibold tracking-tight md:text-4xl">{p.title}</div>
              <div className="mt-2 text-sm text-white/80">Premium subscription showcase with instant Tebex-backed checkout flow.</div>
            </div>
            <Badge className="border-amber-200/40 bg-amber-200/20 text-amber-50">PREMIUM PASS</Badge>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-white/20 bg-black/25 p-4">
              <div className="text-xs uppercase tracking-wide text-white/60">Monthly price</div>
              <div className="mt-2 text-3xl font-semibold">{formatFiat(p.orbsPrice, store.currencyCode ?? "USD")}</div>
            </div>
            <div className="rounded-2xl border border-white/20 bg-black/25 p-4">
              <div className="text-xs uppercase tracking-wide text-white/60">Delivery</div>
              <div className="mt-2 text-sm text-white/85">Typical instant/queued execution depending on load.</div>
            </div>
            <div className="rounded-2xl border border-white/20 bg-black/25 p-4">
              <div className="text-xs uppercase tracking-wide text-white/60">Checkout</div>
              <div className="mt-2 text-sm text-white/85">Secure payment and fulfillment by Tebex.</div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/20 bg-black/30 p-5">
            <div className="text-sm font-semibold text-white/90">Everything included</div>
            <div className="mt-3">
              <Lore lines={p.lore} />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
