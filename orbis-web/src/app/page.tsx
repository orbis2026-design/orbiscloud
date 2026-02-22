import { getStoreSettings } from "@/lib/settings";
import { listActiveProductsByCategory } from "@/lib/store";
import { ProductCard } from "@/components/product-card";
import { CategoryCard } from "@/components/category-card";
import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";
import { auth } from "@/auth";

export default async function HomePage() {
  const session = await auth();
  const role = session?.user?.role ?? "USER";
  const canAccessStudio = role === "EDITOR" || role === "ADMIN";
  const store = await getStoreSettings();
  const ranks = await listActiveProductsByCategory("ranks");
  const crates = await listActiveProductsByCategory("crates");
  const orbs = await listActiveProductsByCategory("orbs");

  const featuredKeys = store.featuredKeys?.length ? store.featuredKeys : ["rank_cumulus", "rank_nimbus", "rank_zenith"];
  const featured = ranks.filter((p) => featuredKeys.includes(p.key)).slice(0, 3);

  const browseCards = [
    { title: "Ranks", description: "Utility perks + cosmetics. No pay-to-win.", href: "/store?c=ranks" },
    { title: "Crates", description: "Cosmetics and limited drops.", href: "/store?c=crates" },
    { title: "Battle Pass", description: "Premium monthly pass.", href: "/battle-pass" },
    { title: "Orbs", description: "Network currency packs.", href: "/store?c=orbs" },
    ...(canAccessStudio ? [{ title: "Studio", description: "In-browser editing and media.", href: "/studio" }] : []),
    { title: "Support", description: "FAQ, tickets, and help.", href: "/support" },
  ];

  return (
    <div className="space-y-10">
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="md:col-span-2">
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-2xl font-semibold tracking-tight">Category-first storefront.</div>
              <p className="mt-1 text-sm text-white/60">
                Browse, choose, checkout. No marketing walls. High clarity on what you get and who receives it.
              </p>
            </div>
            <SmartLink
              href="/store?c=ranks"
              className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-white/90"
            >
              Open Store
            </SmartLink>
          </CardContent>
        </Card>

        <div className="md:col-span-2">
          <div className="mb-3 flex items-end justify-between">
            <div>
              <div className="text-sm font-semibold text-white/85">Featured</div>
              <div className="text-xs text-white/50">Most popular picks. (1×3 panel)</div>
            </div>
            <SmartLink href="/store" className="text-sm text-white/60 underline decoration-white/20">
              View all
            </SmartLink>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {featured.map((p) => (
              <ProductCard key={p.key} product={p} currencySymbol={store.currencySymbol} featured />
            ))}
          </div>
        </div>

        <div className="md:col-span-2">
          <div className="mb-3">
            <div className="text-sm font-semibold text-white/85">Browse</div>
            <div className="text-xs text-white/50">Navigation over fluff. (3×2 panel)</div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {browseCards.map((c) => (
              <CategoryCard key={c.title} title={c.title} description={c.description} href={c.href} />
            ))}
          </div>
        </div>

        <Card className="md:col-span-2">
          <CardContent className="flex flex-col gap-2">
            <div className="text-sm font-semibold text-white/85">Why Orbs?</div>
            <p className="text-sm text-white/60">
              Everything prices in one network currency. It simplifies UX, enables bundles, and lets you run promos
              without remaking the product catalog.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {orbs.slice(0, 3).map((p) => (
                <SmartLink
                  key={p.key}
                  href="/store?c=orbs"
                  className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/80 hover:bg-white/10"
                >
                  {p.title}
                </SmartLink>
              ))}
              <SmartLink
                href="/store?c=orbs"
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/70 hover:bg-white/10"
              >
                See all Orbs packs
              </SmartLink>
            </div>
          </CardContent>
        </Card>

        <div className="md:col-span-2 grid gap-4 md:grid-cols-3">
          {crates.slice(0, 3).map((p) => (
            <ProductCard key={p.key} product={p} currencySymbol={store.currencySymbol} />
          ))}
        </div>
      </div>
    </div>
  );
}
