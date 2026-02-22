"use client";

import React, { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Lore } from "@/components/lore";
import { formatOrbs } from "@/lib/orbs";
import type { ProductRow } from "@/lib/store";
import { addToCartAction } from "@/app/store/actions";
import { RANKS } from "@/lib/brand";

const rarityBadge: Record<string, string> = {
  common: "border-slate-400/20 bg-slate-400/10 text-slate-100",
  uncommon: "border-emerald-400/20 bg-emerald-400/10 text-emerald-100",
  rare: "border-sky-400/20 bg-sky-400/10 text-sky-100",
  epic: "border-violet-400/20 bg-violet-400/10 text-violet-100",
  mythic: "border-pink-400/20 bg-pink-400/10 text-pink-100",
  legend: "border-amber-400/20 bg-amber-400/10 text-amber-100",
};

const rarityGradient: Record<string, { from: string; to: string }> = {
  common: { from: "#64748b", to: "#94a3b8" },
  uncommon: { from: "#10b981", to: "#34d399" },
  rare: { from: "#38bdf8", to: "#6366f1" },
  epic: { from: "#8b5cf6", to: "#c084fc" },
  mythic: { from: "#ec4899", to: "#fb7185" },
  legend: { from: "#f59e0b", to: "#f97316" },
};

export function ProductCard({
  product,
  currencySymbol,
  featured,
}: {
  product: ProductRow;
  currencySymbol: string;
  featured?: boolean;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [pending, start] = useTransition();

  const badgeCls = useMemo(() => rarityBadge[product.rarity] ?? rarityBadge.rare, [product.rarity]);
  const rankStyle = useMemo(() => {
    const key = Object.keys(RANKS).find((r) => product.title.toLowerCase().includes(r));
    return key ? RANKS[key] : null;
  }, [product.title]);

  const baseGradient = rankStyle ?? rarityGradient[product.rarity] ?? rarityGradient.rare;
  const cardStyle = {
    borderColor: `${baseGradient.from}aa`,
    background: `linear-gradient(155deg, ${baseGradient.from}66 0%, ${baseGradient.to}42 100%)`,
    boxShadow: `inset 0 0 0 1px ${baseGradient.to}22`,
  };

  return (
    <Card
      className={featured ? "border-white/20 bg-white/[0.05]" : "cursor-pointer"}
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
        <div className="mb-3 overflow-hidden rounded-xl border border-white/10 bg-black/20">
          {product.imageUrl ? (
            <img src={product.imageUrl} alt={product.title} className="h-36 w-full object-cover" loading="lazy" />
          ) : (
            <div className="px-3 py-2 text-[11px] uppercase tracking-wide text-white/55">
              Image / Icon / Banner / Logo / Product placeholder
            </div>
          )}
        </div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold">{product.title}</div>
            {product.blurb ? <div className="mt-1 text-sm text-white/60">{product.blurb}</div> : null}
          </div>
          <Badge
            className={badgeCls}
            style={rankStyle ? { background: `linear-gradient(90deg, ${rankStyle.from}40, ${rankStyle.to}40)` } : undefined}
          >
            {product.rarity.toUpperCase()}
          </Badge>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <div className="text-sm text-white/60">Price</div>
          <div className="text-base font-semibold">{formatOrbs(product.orbsPrice, currencySymbol)}</div>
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
          <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
            <Lore lines={product.lore} />
          </div>
        ) : null}

        <div className="mt-auto pt-3 text-xs text-white/35">
          Delivery: instant (or queue-based). Refunds require staff review.
        </div>
      </CardContent>
    </Card>
  );
}
