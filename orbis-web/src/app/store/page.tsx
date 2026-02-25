import { listActiveCategories, listActiveProductsByCategory } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { ProductCard } from "@/components/product-card";
import { SmartLink } from "@/components/smart-link";
import { Card, CardContent } from "@/components/ui/card";

const labels: Record<string, string> = {
  ranks: "Ranks",
  crates: "Crates",
  passes: "Battle Pass",
  orbs: "Orbs",
};

export default async function StoreLandingPage() {
  const store = await getStoreSettings();
  const categories = await listActiveCategories();
  const featured = await listActiveProductsByCategory("ranks");

  return (
    <div className="space-y-8">
      <Card>
        <CardContent className="space-y-3">
          <div className="text-2xl font-semibold">Store</div>
          <p className="text-sm text-white/60">
            Browse categories, pick your package, and checkout securely with Tebex.
          </p>
          <div className="flex flex-wrap gap-2">
            {categories.map((slug) => (
              <SmartLink
                key={slug}
                href={`/store/category/${slug}`}
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm hover:bg-white/10"
              >
                {labels[slug] ?? slug}
              </SmartLink>
            ))}
          </div>
        </CardContent>
      </Card>

      <div>
        <div className="mb-3 text-sm font-semibold text-white/85">Featured packages</div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {featured.slice(0, 3).map((p) => (
            <div key={p.key} className="space-y-2">
              <ProductCard product={p} currencyCode={store.currencyCode ?? "USD"} featured />
              <SmartLink
                href={`/store/package/${p.key}`}
                className="inline-flex rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/80 hover:bg-white/10"
              >
                Open package page
              </SmartLink>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
