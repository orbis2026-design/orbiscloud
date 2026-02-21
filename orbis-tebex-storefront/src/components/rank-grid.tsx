"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { RankCard } from "@/components/rank-card";
import { Button } from "@/components/ui/button";
import { RANKS, type RankKey } from "@/lib/brand";
import { ensureBasket, addPackageToBasket, fetchListings } from "@/lib/tebex-client";
import { findRankPackage, pickPackagePrice } from "@/lib/rank-mapping";
import { formatMoney } from "@/lib/money";
import type { TebexCategory } from "@/lib/tebex-types";
import type { SiteConfig } from "@/lib/site-config";
import { useRouteLoader } from "@/components/route-loading";
import { formatOrbsFromMoney } from "@/lib/orbs";

const rankOrder: RankKey[] = ["cirrus", "cumulus", "stratus", "nimbus", "zenith"];

const FALLBACK_BULLETS = ["Rank badge + role sync", "Network-wide entitlement delivery", "Fast checkout flow"];

export function RankGrid() {
  const router = useRouter();
  const { startLoading } = useRouteLoader();

  const [busy, setBusy] = useState<string | null>(null);
  const [cats, setCats] = useState<TebexCategory[] | null>(null);
  const [cfg, setCfg] = useState<SiteConfig | null>(null);

  useEffect(() => {
    let alive = true;

    fetch("/api/site-config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => alive && j && setCfg(j))
      .catch(() => {});

    fetchListings()
      .then((d) => alive && setCats(d))
      .catch((e) => {
        console.error(e);
        toast.error("Could not load store listings.");
        alive && setCats([]);
      });

    return () => {
      alive = false;
    };
  }, []);

  const mapped = useMemo(() => {
    const categories = cats ?? [];
    return Object.fromEntries(
      rankOrder.map((rk) => {
        const pkg = findRankPackage(categories, rk);
        const price = pkg ? pickPackagePrice(pkg) : {};
        return [rk, { pkg, price }];
      })
    ) as Record<RankKey, { pkg: any; price: { amount?: number; currency?: string } }>;
  }, [cats]);

  const bullets = cfg?.ranks?.bullets?.length ? cfg.ranks.bullets : FALLBACK_BULLETS;
  const subtitleFallback = cfg?.ranks?.cardSubtitleFallback ?? "Minimal perks. Cosmetics stay optional.";
  const detailsToastTitle = cfg?.ranks?.detailsToastTitle ?? "Tip";
  const detailsToastBody =
    cfg?.ranks?.detailsToastBody ?? "Keep descriptions short. Let the rank card and delivery promise do the selling.";

  async function select(rank: RankKey) {
    const entry = mapped[rank];
    if (!entry?.pkg?.id) {
      toast.error(`No Tebex package found for ${RANKS[rank].label}.`);
      toast.message("Name your packages like: Rank: Cirrus (etc).", { duration: 4500 });
      return;
    }

    try {
      setBusy(rank);
      const basket = await ensureBasket();
      await addPackageToBasket(basket.ident, entry.pkg.id, 1);
      toast.success(`${RANKS[rank].label} added to cart.`);
      startLoading();
      router.push("/cart");
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message ?? "Checkout failed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {rankOrder.map((k) => {
        const entry = mapped[k];
        const showOrbs = (cfg as any)?.orbs?.enabled !== false;
        const price =
          entry?.price?.amount !== undefined
            ? showOrbs
              ? formatOrbsFromMoney(entry.price.amount, entry.price.currency, cfg)
              : formatMoney(entry.price.amount, entry.price.currency)
            : null;

        return (
          <RankCard
            key={k}
            rank={k}
            subtitle={price ? `Starting at ${price}` : subtitleFallback}
            actions={
              <>
                <Button onClick={() => select(k)} disabled={busy !== null}>
                  {busy === k ? "Adding…" : "Select"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => toast.message(detailsToastTitle, { description: detailsToastBody })}
                >
                  Details
                </Button>
              </>
            }
          >
            <ul className="list-disc pl-5 space-y-1">
              {bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>

            {!cats ? (
              <div className="mt-4 text-xs text-white/45">Loading prices…</div>
            ) : !entry?.pkg ? (
              <div className="mt-4 text-xs text-white/45">
                Package not found. Expected name: <span className="text-white/70">Rank: {RANKS[k].label}</span>
              </div>
            ) : null}
          </RankCard>
        );
      })}
    </div>
  );
}
