import { listActiveProductsByCategory } from "@/lib/store";
import { getStoreSettings } from "@/lib/settings";
import { ShopGridClient } from "@/components/shop-grid-client";
import { StoreIdentityCard } from "@/components/store-identity-card";
import { SmartLink } from "@/components/smart-link";

const categories = [
  { key: "ranks", label: "Ranks" },
  { key: "crates", label: "Crates" },
  { key: "passes", label: "Passes" },
  { key: "orbs", label: "Orbs" },
] as const;

export default async function StorePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const c = typeof sp.c === "string" ? sp.c : "ranks";
  const active = categories.some((x) => x.key === c) ? c : "ranks";

  const store = await getStoreSettings();
  const products = await listActiveProductsByCategory(active);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((cat) => (
          <SmartLink
            key={cat.key}
            href={`/store?c=${cat.key}`}
            className={
              cat.key === active
                ? "rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-sm"
                : "rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/70 hover:bg-white/10"
            }
          >
            {cat.label}
          </SmartLink>
        ))}
        <div className="ml-auto text-sm text-white/50">
          Want the premium pass?{" "}
          <SmartLink href="/battle-pass" className="underline decoration-white/25 hover:decoration-white/60">
            Battle Pass
          </SmartLink>
        </div>
      </div>

      <ShopGridClient products={products} currencySymbol={store.currencySymbol} featuredKeys={store.featuredKeys} />

      <StoreIdentityCard />

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/60">
        <div className="font-semibold text-white/80">Receiver certainty</div>
        <div className="mt-1">
          In Milestone 4 we add a receiver confirmation step (Minecraft username) before checkout to reduce mis-targeted
          purchases and refunds.
        </div>
      </div>
    </div>
  );
}
