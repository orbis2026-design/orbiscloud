import { ShopGrid } from "@/components/shop-grid";
import { ReceiverBanner } from "@/components/receiver-banner";

export default function BattlePassPage() {
  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="rounded-3xl border border-white/10 bg-card p-6 shadow-soft">
        <h1 className="text-2xl font-semibold">Battle Pass</h1>
        <p className="mt-2 text-sm text-white/70">Progress by playing. Cosmetics, Orbs, and seasonal flex.</p>
      </div>

      <ReceiverBanner compact />

      <ShopGrid onlyItemKeys={["battle_pass"]} hideControls hideNote compactCards showBundles={false} />
    </div>
  );
}
