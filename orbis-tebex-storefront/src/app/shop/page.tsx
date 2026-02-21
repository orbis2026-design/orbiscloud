import { ShopGrid } from "@/components/shop-grid";
import { ReceiverBanner } from "@/components/receiver-banner";
import { ShopSectionTabs, type ShopTab } from "@/components/shop-section-tabs";
import { TrustStrip } from "@/components/trust-strip";
import { DeliveryPanel } from "@/components/delivery-panel";
import { RouteLoaderLink } from "@/components/route-loading";
import { getSiteConfig } from "@/lib/site-config";

export default async function ShopPage() {
  const cfg = await getSiteConfig();
  const shop = (cfg as any)?.shop ?? {};
  const title = shop?.sectionTitle ?? "Shop";
  const intro = shop?.intro ?? "";
  const trustBadges = Array.isArray(shop?.trustBadges) ? shop.trustBadges.map(String) : [];
  const sectionOrder = Array.isArray(shop?.sectionOrder) ? shop.sectionOrder.map(String) : ["ranks", "crates", "passes", "orbs"];
  const note = (cfg as any)?.orbs?.note as string | undefined;

  const labels: Record<string, string> = {
    bundles: "Bundles",
    ranks: "Ranks",
    crates: "Crates",
    passes: "Battle Pass",
    orbs: "Orbs",
  };

  const tabs: ShopTab[] = sectionOrder
    .filter((k: string) => k in labels)
    .map((k: string) => ({ id: `sec-${k}`, label: labels[k] }));

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      <section className="rounded-3xl border border-white/10 bg-card p-6 shadow-soft">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold">{title}</h1>
            {intro ? <p className="mt-2 max-w-2xl text-sm text-white/70">{intro}</p> : null}

            <div className="mt-4 flex flex-wrap gap-3">
              <a
                href="#sec-ranks"
                className="inline-flex h-10 items-center rounded-full border border-white/10 bg-white/10 px-4 text-sm font-semibold text-white hover:border-white/15"
              >
                Start with a rank
              </a>
              <RouteLoaderLink
                href="/cart"
                className="inline-flex h-10 items-center rounded-full border border-white/10 bg-black/10 px-4 text-sm font-semibold text-white/85 hover:text-white hover:border-white/15"
              >
                View cart
              </RouteLoaderLink>
            </div>
          </div>

          <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-black/15 p-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-white/60">Checkout promise</div>
            <div className="mt-3">
              <TrustStrip items={trustBadges} compact />
            </div>
            {note ? <div className="mt-3 text-xs text-white/55">{note}</div> : null}

            <div className="mt-4">
              <DeliveryPanel cfg={cfg} compact />
            </div>
          </div>
        </div>
      </section>

      <ReceiverBanner />

      <ShopSectionTabs tabs={tabs} />

      {sectionOrder.includes("bundles") ? (
        <section id="sec-bundles" className="scroll-mt-40 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-white/90">Bundles</h2>
            <p className="mt-1 text-sm text-white/70">One click, multiple items. Starter kits and seasonal pushes.</p>
          </div>
          <ShopGrid hideControls hideNote compactCards showCategories={false} />
        </section>
      ) : null}

      <section id="sec-ranks" className="scroll-mt-40 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-white/90">Ranks</h2>
          <p className="mt-1 text-sm text-white/70">Permanent entitlements. Minimal perks. No pay-to-win.</p>
        </div>
        <ShopGrid onlyCategoryKeys={["ranks"]} hideControls hideNote compactCards showBundles={false} />
      </section>

      <section id="sec-crates" className="scroll-mt-40 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-white/90">Crates</h2>
          <p className="mt-1 text-sm text-white/70">Cosmetic-forward. Weekly and Monthly included.</p>
        </div>
        <ShopGrid onlyCategoryKeys={["crates"]} hideControls hideNote compactCards showBundles={false} />
      </section>

      <section id="sec-passes" className="scroll-mt-40 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-white/90">Battle Pass</h2>
          <p className="mt-1 text-sm text-white/70">Season progression with cosmetic rewards.</p>
        </div>
        <ShopGrid onlyCategoryKeys={["passes"]} hideControls hideNote compactCards showBundles={false} />
      </section>

      <section id="sec-orbs" className="scroll-mt-40 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-white/90">Orbs</h2>
          <p className="mt-1 text-sm text-white/70">Network currency top-ups for cosmetics and passes.</p>
        </div>
        <ShopGrid onlyCategoryKeys={["orbs"]} hideControls hideNote compactCards showBundles={false} />
      </section>
    </div>
  );
}
