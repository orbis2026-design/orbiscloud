import { ShopGrid } from "@/components/shop-grid";

export default function CratesPage() {
  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="rounded-3xl border border-white/10 bg-card p-6 shadow-soft">
        <h1 className="text-2xl font-semibold">Crates</h1>
        <p className="mt-2 text-sm text-white/70">Keys and crates. Weekly and monthly are the steady drip.</p>
      </div>

      <ShopGrid onlyCategoryKeys={["crates"]} hideControls hideNote compactCards showBundles={false} />
    </div>
  );
}
