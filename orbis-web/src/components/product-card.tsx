"use client";

import React, { useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Lore } from "@/components/lore";
import { formatFiat } from "@/lib/currency";
import type { ProductRow } from "@/lib/store";
import { addToCartAction } from "@/app/store/actions";
import { RANKS } from "@/lib/brand";
import { RARITY_NEON_GRADIENTS } from "@/lib/brand-gradients";

const CURRENCY_KEY = "orbis.currency";

const rarityBadge: Record<string, string> = {
  common: "border-indigo-300/50 bg-indigo-200/20 text-indigo-50",
  uncommon: "border-emerald-300/50 bg-emerald-300/20 text-emerald-50",
  rare: "border-cyan-300/50 bg-cyan-300/20 text-cyan-50",
  epic: "border-fuchsia-300/50 bg-fuchsia-300/20 text-fuchsia-50",
  mythic: "border-pink-300/50 bg-pink-300/20 text-pink-50",
  legend: "border-amber-300/50 bg-amber-300/20 text-amber-50",
};

export function ProductCard({
  product,
  currencyCode,
  featured,
}: {
  product: ProductRow;
  currencyCode: string;
  featured?: boolean;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [pending, start] = useTransition();
  const [activeCurrencyCode, setActiveCurrencyCode] = useState(currencyCode);

  useEffect(() => {
    const stored = window.localStorage.getItem(CURRENCY_KEY);
    if (stored) {
      setActiveCurrencyCode(stored);
      return;
    }

    setActiveCurrencyCode(currencyCode);
  }, [currencyCode]);

  const badgeCls = useMemo(() => rarityBadge[product.rarity] ?? rarityBadge.rare, [product.rarity]);
  const rankStyle = useMemo(() => {
    const key = Object.keys(RANKS).find((r) => product.title.toLowerCase().includes(r));
    return key ? RANKS[key] : null;
  }, [product.title]);

  const rarityStops = RARITY_NEON_GRADIENTS[product.rarity] ?? RARITY_NEON_GRADIENTS.rare;
  const baseGradient = rankStyle ? [rankStyle.from, rankStyle.to, rankStyle.to] : rarityStops;

  const cardStyle = {
    borderColor: `${baseGradient[0]}d9`,
    background: `linear-gradient(155deg, ${baseGradient[0]}55 0%, ${baseGradient[1]}44 48%, ${(baseGradient[2] ?? baseGradient[0])}3a 100%)`,
    boxShadow: `0 18px 50px ${baseGradient[0]}22, inset 0 0 0 1px ${baseGradient[1]}55`,
  };

  return (
    <Card
      className={featured ? "border-white/35 bg-white/[0.09]" : "cursor-pointer"}
      style={cardStyle}
      role="button"
      tabIndex={0}
      onClick={() => setShowDetails((v) => !v)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setShowDetails((v) => !v);
        }
      }}
    >
      <CardContent className="flex h-full flex-col">
        <div className="mb-3 overflow-hidden rounded-xl border border-white/20 bg-black/35">
          <img
            src={product.imageUrl || "/ui/transition.svg"}
            alt={product.title}
            className="h-36 w-full object-cover saturate-150"
            loading="lazy"
          />
        </div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold">{product.title}</div>
            {product.blurb ? <div className="mt-1 text-sm text-white/70">{product.blurb}</div> : null}
          </div>
          <Badge
            className={badgeCls}
            style={{
              background: `linear-gradient(110deg, ${baseGradient[0]}66, ${baseGradient[1]}66, ${(baseGradient[2] ?? baseGradient[0])}66)`,
              color: "#f8fafc",
              textShadow: `0 0 14px ${baseGradient[1]}, 0 0 28px ${(baseGradient[2] ?? baseGradient[0])}`,
              boxShadow: `0 0 0 1px ${baseGradient[0]}99 inset, 0 0 16px ${baseGradient[1]}66`,
            }}
          >
            {product.rarity.toUpperCase()}
          </Badge>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <div className="text-sm text-white/65">Price</div>
          <div className="text-base font-semibold">{formatFiat(product.orbsPrice, activeCurrencyCode)}</div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              start(async () => addToCartAction({ key: product.key, qty: 1 }));
            }}
            disabled={pending}
          >
            {pending ? "Adding…" : "Buy"}
          </Button>
        </div>

        {showDetails ? (
          <div className="mt-4 rounded-xl border border-white/15 bg-slate-950/60 p-3">
            <Lore lines={product.lore} />
          </div>
        ) : null}

        <div className="mt-auto pt-3 text-xs text-white/45">
          Delivery: instant (or queue-based). Refunds require staff review.
        </div>
      </CardContent>
    </Card>
  );
}
