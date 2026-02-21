"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { StoreItemCard, type StoreRarity } from "@/components/store-item-card";
import { Input } from "@/components/ui/input";
import { trackAddToCart } from "@/components/analytics";
import { ensureBasket, fetchListings, addPackageToBasket } from "@/lib/tebex-client";
import type { TebexCategory } from "@/lib/tebex-types";
import { findPackageByNamePatterns, pickPackagePrice } from "@/lib/tebex-mapping";
import { formatOrbsFromMoney, formatOrbs } from "@/lib/orbs";
import type { SiteConfig } from "@/lib/site-config";

type ShopItem = {
  key: string;
  title: string;
  rarity: StoreRarity;
  orbCost?: number;
  tag?: { label: string; tone?: "muted" | "good" | "hot" | "value" };
  tebexNamePatterns: string[];
  lore: string[];
};

type ShopCategory = {
  key: string;
  title: string;
  description?: string;
  items: ShopItem[];
};

type ShopBundle = {
  key: string;
  title: string;
  description?: string;
  rarity: StoreRarity;
  tag?: { label: string; tone?: "muted" | "good" | "hot" | "value" };
  itemKeys: string[];
  lore: string[];
};

async function api<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error(await res.text().catch(() => ""));
  return res.json() as Promise<T>;
}

function stripMc(s: string): string {
  // Remove Minecraft formatting codes (\u00a7x)
  return s.replace(/§./g, "");
}

function norm(s: string): string {
  return stripMc(s).toLowerCase();
}

export function ShopGrid({
  onlyCategoryKeys,
  onlyItemKeys,
  hideControls,
  defaultCategoryKey,
  hideNote,
  compactCards,
  showBundles,
  showCategories,
}: {
  onlyCategoryKeys?: string[];
  onlyItemKeys?: string[];
  hideControls?: boolean;
  defaultCategoryKey?: string;
  hideNote?: boolean;
  compactCards?: boolean;
  showBundles?: boolean;
  showCategories?: boolean;
} = {}) {
  const [cfg, setCfg] = useState<SiteConfig | null>(null);
  const [cats, setCats] = useState<TebexCategory[] | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [active, setActive] = useState<string>(defaultCategoryKey ?? "all");
  const [q, setQ] = useState<string>("");

  useEffect(() => {
    api<SiteConfig>("/api/site-config")
      .then(setCfg)
      .catch((e) => {
        console.warn("[shop] config load failed", e);
        setCfg(null);
      });

    fetchListings()
      .then(setCats)
      .catch((e) => {
        console.error(e);
        toast.error("Could not load Tebex listings.");
      });
  }, []);

  const categories: ShopCategory[] = useMemo(() => {
    const raw = (cfg as any)?.shop?.categories;
    if (!Array.isArray(raw)) return [];

    const parsed = raw
      .filter((c: any) => c && typeof c.key === "string" && typeof c.title === "string" && Array.isArray(c.items))
      .map((c: any) => ({
        key: String(c.key),
        title: String(c.title),
        description: typeof c.description === "string" ? c.description : undefined,
        items: (c.items as any[])
          .filter((i) => i && typeof i.key === "string" && typeof i.title === "string")
          .map((i) => ({
            key: String(i.key),
            title: String(i.title),
            rarity: (i.rarity as StoreRarity) || "common",
            orbCost: typeof i.orbCost === "number" ? i.orbCost : undefined,
            tag:
              typeof i.tag === "string" && i.tag
                ? {
                    label: String(i.tag),
                    tone: (i.tagTone as any) || undefined,
                  }
                : undefined,
            tebexNamePatterns: Array.isArray(i.tebexNamePatterns) ? i.tebexNamePatterns.map(String) : [],
            lore: Array.isArray(i.lore) ? i.lore.map(String) : [],
          })),
      }));

    const onlyCats = Array.isArray(onlyCategoryKeys) && onlyCategoryKeys.length ? new Set(onlyCategoryKeys) : null;
    const onlyItems = Array.isArray(onlyItemKeys) && onlyItemKeys.length ? new Set(onlyItemKeys) : null;

    const filtered = parsed
      .filter((c) => (onlyCats ? onlyCats.has(c.key) : true))
      .map((c) => ({
        ...c,
        items: onlyItems ? c.items.filter((i) => onlyItems.has(i.key)) : c.items,
      }))
      .filter((c) => c.items.length > 0);

    return filtered;
  }, [cfg, onlyCategoryKeys, onlyItemKeys]);

  const categoriesVisible = useMemo(() => {
    return showCategories === false ? [] : categories;
  }, [categories, showCategories]);

  const bundles: ShopBundle[] = useMemo(() => {
    const raw = (cfg as any)?.shop?.bundles;
    if (!Array.isArray(raw)) return [];

    const parsed = raw
      .filter((b: any) => b && typeof b.key === "string" && typeof b.title === "string")
      .map((b: any) => ({
        key: String(b.key),
        title: String(b.title),
        description: typeof b.description === "string" ? b.description : undefined,
        rarity: (b.rarity as StoreRarity) || "common",
        tag:
          typeof b.tag === "string" && b.tag
            ? {
                label: String(b.tag),
                tone: (b.tagTone as any) || undefined,
              }
            : undefined,
        itemKeys: Array.isArray(b.itemKeys) ? b.itemKeys.map(String) : [],
        lore: Array.isArray(b.lore) ? b.lore.map(String) : [],
      }));

    const onlyItems = Array.isArray(onlyItemKeys) && onlyItemKeys.length ? new Set(onlyItemKeys) : null;
    if (showBundles === false) return [];
    if (!onlyItems) return parsed;

    // If a page only wants a single item, hide bundles by default.
    return [];
  }, [cfg, onlyItemKeys, showBundles]);

  const itemMap = useMemo(() => {
    const m = new Map<string, ShopItem>();
    for (const c of categories) for (const i of c.items) m.set(i.key, i);
    return m;
  }, [categories]);

  const showControls = !hideControls && (categoriesVisible.length > 1 || bundles.length > 0);

  const pills = useMemo(() => {
    const base: { key: string; label: string }[] = [{ key: "all", label: "All" }];
    if (bundles.length) base.push({ key: "bundles", label: "Bundles" });
    for (const c of categoriesVisible) base.push({ key: c.key, label: c.title });
    return base;
  }, [categoriesVisible, bundles.length]);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();

    const matchItem = (i: ShopItem) => {
      if (!query) return true;
      const hay = `${i.title}\n${i.lore.join("\n")}`;
      return norm(hay).includes(query);
    };

    const matchBundle = (b: ShopBundle) => {
      if (!query) return true;
      const hay = `${b.title}\n${b.lore.join("\n")}\n${b.itemKeys.join(" ")}`;
      return norm(hay).includes(query);
    };

    const catsOut = categoriesVisible
      .filter((c) => (active === "all" || active === c.key) && active !== "bundles")
      .map((c) => ({ ...c, items: c.items.filter(matchItem) }))
      .filter((c) => c.items.length > 0);

    const bundlesOut = bundles.filter((b) => (active === "all" || active === "bundles") && matchBundle(b));

    return { categories: catsOut, bundles: bundlesOut };
  }, [categoriesVisible, bundles, active, q]);

  async function addItem(item: ShopItem) {
    if (!cats) {
      toast.error("Listings not loaded yet.");
      return;
    }
    const p = findPackageByNamePatterns(cats, item.tebexNamePatterns);
    if (!p) {
      toast.error("Package not found in Tebex listings.", { description: item.tebexNamePatterns.join(" · ") });
      return;
    }

    try {
      setBusyKey(item.key);
      const basket = await ensureBasket();
      const id = (p.package_id ?? (p as any).id) as any;
      await addPackageToBasket(basket.ident, id, 1);
      trackAddToCart(item.key);
      toast.success("Added to cart", { description: item.title });
    } catch (e: any) {
      console.error(e);
      toast.error("Add to cart failed", { description: e?.message ?? "Unknown error" });
    } finally {
      setBusyKey(null);
    }
  }

  async function addBundle(b: ShopBundle) {
    if (!cats) {
      toast.error("Listings not loaded yet.");
      return;
    }

    const items = b.itemKeys.map((k) => itemMap.get(k)).filter(Boolean) as ShopItem[];
    if (!items.length) {
      toast.error("Bundle has no valid items.");
      return;
    }

    const resolved = items.map((i) => ({ item: i, pkg: findPackageByNamePatterns(cats, i.tebexNamePatterns) }));
    const missing = resolved.filter((r) => !r.pkg);
    if (missing.length) {
      toast.error("Bundle is missing Tebex packages.", { description: missing.map((m) => m.item.title).join(", ") });
      return;
    }

    try {
      setBusyKey(`bundle:${b.key}`);
      const basket = await ensureBasket();
      for (const r of resolved) {
        const id = ((r.pkg as any).package_id ?? (r.pkg as any).id) as any;
        await addPackageToBasket(basket.ident, id, 1);
      }
      trackAddToCart(`bundle:${b.key}`);
      toast.success("Bundle added", { description: b.title });
    } catch (e: any) {
      console.error(e);
      toast.error("Add bundle failed", { description: e?.message ?? "Unknown error" });
    } finally {
      setBusyKey(null);
    }
  }

  function itemPriceLabel(item: ShopItem): string | null {
    if (!cfg) return null;
    if (typeof item.orbCost === "number") return formatOrbs(item.orbCost, cfg);
    if (!cats) return null;
    const p = findPackageByNamePatterns(cats, item.tebexNamePatterns);
    if (!p) return null;
    const { amount, currency } = pickPackagePrice(p);
    return formatOrbsFromMoney(amount, currency, cfg);
  }

  function bundlePriceLabel(b: ShopBundle): { label: string | null; missing: boolean } {
    if (!cfg || !cats) return { label: null, missing: false };

    const items = b.itemKeys.map((k) => itemMap.get(k)).filter(Boolean) as ShopItem[];
    if (!items.length) return { label: null, missing: true };

    const pkgs = items
      .map((i) => findPackageByNamePatterns(cats, i.tebexNamePatterns))
      .filter(Boolean) as any[];

    if (pkgs.length !== items.length) return { label: null, missing: true };

    const prices = pkgs.map((p) => pickPackagePrice(p));
    const currency = prices[0]?.currency;
    if (!currency || prices.some((x) => x.currency !== currency)) return { label: null, missing: false };

    const sum = prices.reduce((acc, x) => acc + (typeof x.amount === "number" ? x.amount : 0), 0);
    return { label: formatOrbsFromMoney(sum, currency, cfg), missing: false };
  }

  const note = hideNote ? undefined : ((cfg as any)?.orbs?.note as string | undefined);

  if (!categories.length && !bundles.length) {
    return (
      <div className="rounded-3xl border border-white/10 bg-card p-6">
        <div className="text-sm text-white/70">No shop catalog configured yet.</div>
        <div className="mt-2 text-xs text-white/50">
          Open <span className="font-mono">/admin/editor</span> and edit <span className="font-mono">shop.categories</span>.
        </div>
      </div>
    );
  }

  const nothing = filtered.categories.length === 0 && filtered.bundles.length === 0;

  return (
    <div className="space-y-8 mx-auto max-w-6xl">
      {note ? (
        <div className="rounded-3xl border border-white/10 bg-card p-6 text-sm text-white/70">{note}</div>
      ) : null}

      {showControls ? (
        <div className="rounded-3xl border border-white/10 bg-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            {pills.map((p) => (
              <button
                key={p.key}
                onClick={() => setActive(p.key)}
                className={
                  "rounded-full border px-3 py-1 text-xs transition " +
                  (active === p.key
                    ? "border-white/20 bg-white/10 text-white"
                    : "border-white/10 bg-black/10 text-white/70 hover:text-white")
                }
              >
                {p.label}
              </button>
            ))}

            <div className="ml-auto w-full sm:w-[260px]">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search lore…" />
            </div>
          </div>
        </div>
      ) : null}

      {nothing ? (
        <div className="rounded-3xl border border-white/10 bg-card p-6">
          <div className="text-sm text-white/70">No matching items.</div>
          <div className="mt-2 text-xs text-white/50">Try clearing the search or switching categories.</div>
        </div>
      ) : null}

      {filtered.bundles.length ? (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-white/90">Bundles</h2>
            <p className="mt-1 text-sm text-white/70">One click, multiple items. Good for starter kits and seasonal pushes.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.bundles.map((b) => {
              const { label, missing } = bundlePriceLabel(b);
              return (
                <StoreItemCard
                  key={b.key}
                  title={b.title}
                  rarity={b.rarity}
                  tag={b.tag}
                  priceLabel={label}
                  lore={b.lore}
                  missing={missing}
                  disabled={busyKey === `bundle:${b.key}`}
                  loading={!cats}
                  ctaLabel="Add bundle"
                  onAdd={() => addBundle(b)}
                  compact={true}
                />
              );
            })}
          </div>
        </section>
      ) : null}

      {filtered.categories.map((c) => (
        <section key={c.key} className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-white/90">{c.title}</h2>
            {c.description ? <p className="mt-1 text-sm text-white/70">{c.description}</p> : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {c.items.map((item) => {
              const missing = cats ? !findPackageByNamePatterns(cats, item.tebexNamePatterns) : false;
              return (
                <StoreItemCard
                  key={item.key}
                  title={item.title}
                  rarity={item.rarity}
                  tag={item.tag}
                  priceLabel={itemPriceLabel(item)}
                  lore={item.lore}
                  missing={missing}
                  disabled={busyKey === item.key}
                  loading={!cats}
                  onAdd={() => addItem(item)}
                  compact={true}
                />
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
