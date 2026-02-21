import { ShopGrid } from "@/components/shop-grid";
import { ReceiverBanner } from "@/components/receiver-banner";
import { TrustStrip } from "@/components/trust-strip";
import { getSiteConfig } from "@/lib/site-config";

export default async function RanksPage() {
  const cfg = await getSiteConfig();
  const trustBadges = Array.isArray((cfg as any)?.shop?.trustBadges) ? (cfg as any).shop.trustBadges.map(String) : [];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="rounded-3xl border border-white/10 bg-card p-6 shadow-soft">
        <h1 className="text-2xl font-semibold">{cfg.ranks.sectionTitle}</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/70">Pick a tier. Delivery is tied to your Discord-linked identity.</p>
        <div className="mt-4">
          <TrustStrip items={trustBadges} compact />
        </div>
      </div>

      <ReceiverBanner compact />

      <ShopGrid onlyCategoryKeys={["ranks"]} hideControls hideNote compactCards showBundles={false} />
    </div>
  );
}
