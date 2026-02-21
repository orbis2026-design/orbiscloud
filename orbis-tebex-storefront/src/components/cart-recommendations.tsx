"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { SiteConfig } from "@/lib/site-config";
import type { TebexBasket, TebexCategory } from "@/lib/tebex-types";
import { findPackageByNamePatterns, pickPackagePrice } from "@/lib/tebex-mapping";
import { addPackageToBasket } from "@/lib/tebex-client";
import { StoreItemCard, type StoreRarity } from "@/components/store-item-card";
import { formatOrbsFromMoney, formatOrbs } from "@/lib/orbs";

type ShopItem = {
  key: string;
  title: string;
  rarity: StoreRarity;
  orbCost?: number;
  tag?: { label: string; tone?: "muted" | "good" | "hot" | "value" };
  tebexNamePatterns: string[];
  lore: string[];
};

function extractShopItems(cfg: SiteConfig | null): ShopItem[] {
  const raw = (cfg as any)?.shop?.categories;
  if (!Array.isArray(raw)) return [];
  const out: ShopItem[] = [];

  for (const c of raw) {
    if (!c || !Array.isArray(c.items)) continue;
    for (const i of c.items) {
      if (!i || typeof i.key !== "string" || typeof i.title !== "string") continue;
      out.push({
        key: String(i.key),
        title: String(i.title),
        rarity: (i.rarity as StoreRarity) || "common",
        orbCost: typeof i.orbCost === "number" ? i.orbCost : undefined,
        tag:
          typeof (i as any).tag === "string" && (i as any).tag
            ? {
                label: String((i as any).tag),
                tone: ((i as any).tagTone as any) || undefined,
              }
            : undefined,
        tebexNamePatterns: Array.isArray(i.tebexNamePatterns) ? i.tebexNamePatterns.map(String) : [],
        lore: Array.isArray(i.lore) ? i.lore.map(String) : [],
      });
    }
  }

  return out;
}

function looksLike(kind: "rank" | "crate" | "pass", name: string): boolean {
  const n = name.toLowerCase();
  if (kind === "rank") return n.includes("rank") || n.includes("cirrus") || n.includes("cumulus") || n.includes("stratus") || n.includes("nimbus") || n.includes("zenith");
  if (kind === "crate") return n.includes("crate") || n.includes("key");
  return n.includes("pass");
}

export function CartRecommendations({
  ident,
  cfg,
  cats,
  basket,
  onAdded,
}: {
  ident: string;
  cfg: SiteConfig | null;
  cats: TebexCategory[] | null;
  basket: TebexBasket | null;
  onAdded?: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);

  const addonsCfg = (cfg as any)?.shop?.cartAddons ?? {};
  const title = typeof addonsCfg.title === "string" ? addonsCfg.title : "Add-ons";
  const subtitle = typeof addonsCfg.subtitle === "string" ? addonsCfg.subtitle : "Often added with your cart.";
  const maxItems = typeof addonsCfg.maxItems === "number" ? Math.max(1, Math.min(4, addonsCfg.maxItems)) : 3;
  const preferredKeys = Array.isArray(addonsCfg.preferredKeys) ? addonsCfg.preferredKeys.map(String) : [];

  const items = useMemo(() => extractShopItems(cfg), [cfg]);

  const inCart = useMemo(() => {
    const names = (basket?.packages || []).map((p) => String(p?.name ?? ""));
    return new Set(names.filter(Boolean));
  }, [basket]);

  const flags = useMemo(() => {
    const names = Array.from(inCart);
    return {
      hasRank: names.some((n) => looksLike("rank", n)),
      hasCrate: names.some((n) => looksLike("crate", n)),
      hasPass: names.some((n) => looksLike("pass", n)),
    };
  }, [inCart]);

  const itemByKey = useMemo(() => {
    const m = new Map<string, ShopItem>();
    for (const i of items) m.set(i.key, i);
    return m;
  }, [items]);

  const recs = useMemo(() => {
    const order: string[] = [];

    // Config first: explicit, curated picks.
    for (const k of preferredKeys) order.push(k);

    // Heuristics: push the next likely add-ons.
    if (!flags.hasRank) order.push("rank_cirrus");

    if (flags.hasRank && !flags.hasCrate) {
      order.push("crate_weekly", "crate_rare");
    }

    if (!flags.hasPass) {
      order.push("battle_pass");
    }

    // Soft upsell: currency packs.
    order.push("orbs_2500", "orbs_5000");

    const uniq: string[] = [];
    for (const k of order) if (!uniq.includes(k)) uniq.push(k);

    const picked: ShopItem[] = [];
    for (const key of uniq) {
      const it = itemByKey.get(key);
      if (!it) continue;
      // Exclude if something with same patterns already in cart.
      const already = Array.from(inCart).some((n) => it.tebexNamePatterns.some((p) => n.toLowerCase().includes(p.toLowerCase())));
      if (already) continue;
      picked.push(it);
      if (picked.length >= maxItems) break;
    }

    return picked;
  }, [flags, itemByKey, inCart, preferredKeys, maxItems]);

  function priceLabel(item: ShopItem): string | null {
    if (!cfg) return null;
    if (typeof item.orbCost === "number") return formatOrbs(item.orbCost, cfg);
    if (!cats) return null;
    const p = findPackageByNamePatterns(cats, item.tebexNamePatterns);
    if (!p) return null;
    const { amount, currency } = pickPackagePrice(p);
    return formatOrbsFromMoney(amount, currency, cfg);
  }

  async function add(item: ShopItem) {
    if (!cats) {
      toast.error("Listings not loaded.");
      return;
    }
    const p = findPackageByNamePatterns(cats, item.tebexNamePatterns);
    if (!p) {
      toast.error("Package not found.", { description: item.tebexNamePatterns.join(" · ") });
      return;
    }

    try {
      setBusy(item.key);
      const id = ((p as any).package_id ?? (p as any).id) as any;
      await addPackageToBasket(ident, id, 1);
      toast.success("Added", { description: item.title });
      onAdded?.();
    } catch (e: any) {
      console.error(e);
      toast.error("Could not add", { description: e?.message ?? "Unknown error" });
    } finally {
      setBusy(null);
    }
  }

  if (!recs.length) return null;

  return (
    <div className="rounded-3xl border border-white/10 bg-card p-6">
      <div className="text-sm text-white/70">{title}</div>
      {subtitle ? <div className="mt-1 text-xs text-white/50">{subtitle}</div> : null}
      <div className="mt-4 space-y-3">
        {recs.map((it) => {
          const missing = cats ? !findPackageByNamePatterns(cats, it.tebexNamePatterns) : false;
          return (
            <StoreItemCard
              key={it.key}
              title={it.title}
              rarity={it.rarity}
              tag={it.tag}
              priceLabel={priceLabel(it)}
              lore={it.lore}
              missing={missing}
              compact
              disabled={busy === it.key}
              loading={!cats}
              onAdd={() => add(it)}
            />
          );
        })}
      </div>
    </div>
  );
}
