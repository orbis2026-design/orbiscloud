"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { RankCard } from "@/components/rank-card";
import { Button } from "@/components/ui/button";
import { RANKS, type RankKey } from "@/lib/brand";
import { ensureBasket, addPackageToBasket, fetchListings } from "@/lib/tebex-client";
import { findRankPackage, pickPackagePrice } from "@/lib/rank-mapping";
import { formatMoney } from "@/lib/money";
import type { TebexCategory } from "@/lib/tebex-types";

const rankOrder: RankKey[] = ["cirrus", "cumulus", "stratus", "nimbus", "zenith"];

export function RankGrid() {
  const [busy, setBusy] = useState<string | null>(null);
  const [cats, setCats] = useState<TebexCategory[] | null>(null);

  useEffect(() => {
    let alive = true;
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

  async function select(rank: RankKey) {
    const entry = mapped[rank];
    if (!entry?.pkg?.id) {
      toast.error(`No Tebex package found for ${RANKS[rank].label}.`);
      toast.message("Name your packages like: Rank: Cirrus (etc).");
      return;
    }

    try {
      setBusy(rank);
      const basket = await ensureBasket();
      await addPackageToBasket(basket.ident, entry.pkg.id, 1);
      toast.success(`${RANKS[rank].label} added to cart.`);
      window.location.href = "/cart";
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
        const price = entry?.price?.amount !== undefined ? formatMoney(entry.price.amount, entry.price.currency) : null;

        return (
          <RankCard
            key={k}
            rank={k}
            subtitle={price ? `Starting at ${price}` : "Minimal perks. Cosmetics stay optional."}
            actions={
              <>
                <Button onClick={() => select(k)} disabled={busy !== null}>
                  {busy === k ? "Adding…" : "Select"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() =>
                    toast.message("Tip", {
                      description:
                        "Keep descriptions short. Let the rank card and delivery promise do the selling.",
                    })
                  }
                >
                  Details
                </Button>
              </>
            }
          >
            <ul className="list-disc pl-5 space-y-1">
              <li>Rank badge + role sync</li>
              <li>Network-wide entitlement delivery</li>
              <li>Fast checkout flow</li>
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
