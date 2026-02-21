import { ShopGrid } from "@/components/shop-grid";

export default function OrbsPage() {
  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="rounded-3xl border border-white/10 bg-card p-6 shadow-soft">
        <h1 className="text-2xl font-semibold">Orbs</h1>
        <p className="mt-2 text-sm text-white/70">Network currency for cosmetics and progression. Displayed in-store as the primary unit.</p>
      </div>

      <ShopGrid onlyCategoryKeys={["orbs"]} hideControls hideNote compactCards showBundles={false} />
    </div>
  );
}
