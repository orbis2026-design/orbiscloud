import { notFound } from "next/navigation";
import { listActiveProductsByCategory } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { ProductCard } from "@/components/product-card";
import { SmartLink } from "@/components/smart-link";

const known = new Set(["ranks", "crates", "passes", "orbs"]);

export default async function StoreCategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!known.has(slug)) notFound();

  const store = await getStoreSettings();
  const products = await listActiveProductsByCategory(slug);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold capitalize">{slug}</h1>
          <p className="text-sm text-white/60">Choose a package and open the package page for full details.</p>
        </div>
        <SmartLink href="/store" className="text-sm text-white/60 underline decoration-white/20">
          Back to Store
        </SmartLink>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {products.map((product) => (
          <div key={product.key} className="space-y-2">
            <ProductCard product={product} currencyCode={store.currencyCode ?? "USD"} />
            <SmartLink
              href={`/store/package/${product.key}`}
              className="inline-flex rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/80 hover:bg-white/10"
            >
              Open package page
            </SmartLink>
          </div>
        ))}
      </div>
    </div>
  );
}
