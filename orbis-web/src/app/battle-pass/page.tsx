import { getProductByKey } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Lore } from "@/components/lore";
import { formatOrbs } from "@/lib/orbs";

export default async function BattlePassPage() {
  const store = await getStoreSettings();
  const p = await getProductByKey("battle_pass_monthly");

  if (!p) {
    return (
      <div className="text-sm text-white/70">
        Battle Pass is not configured yet.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Battle Pass</div>
        <div className="mt-1 text-sm text-white/60">
          Full-panel premium subscription product. Monthly one-time or recurring (choice at checkout).
        </div>
      </div>

      <Card className="border-amber-400/20 bg-amber-400/5">
        <CardContent className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xl font-semibold">{p.title}</div>
              <Badge className="border-amber-400/20 bg-amber-400/10 text-amber-100">PREMIUM</Badge>
            </div>
            <div className="text-sm text-white/60">{p.blurb}</div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <div className="text-sm font-semibold text-white/85">Price</div>
              <div className="mt-1 text-2xl font-semibold">{formatOrbs(p.orbsPrice, store.currencySymbol)}</div>
              <div className="mt-2 text-xs text-white/55">
                In Milestone 4 this links to Tebex checkout with receiver confirmation + recurring toggle.
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <div className="text-sm font-semibold text-white/85">Billing</div>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-white/60">
                <li>Monthly: one-time purchase (manual renew)</li>
                <li>Monthly recurring (auto-renew) if your payment method supports it</li>
              </ul>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
            <div className="text-sm font-semibold text-white/85">All details</div>
            <div className="mt-3">
              <Lore lines={p.lore} />
            </div>
            <div className="mt-4 text-xs text-white/45">
              Lore format supports Minecraft-style § color codes.
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
