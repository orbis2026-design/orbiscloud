"use client";

import React, { useMemo, useState } from "react";
import type { ProductRow } from "@/lib/store";
import { Input } from "@/components/ui/input";
import { ProductCard } from "@/components/product-card";

function norm(s: string) {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

export function ShopGridClient({
  products,
  currencySymbol,
  featuredKeys,
}: {
  products: ProductRow[];
  currencySymbol: string;
  featuredKeys?: string[];
}) {
  const [query, setQuery] = useState("");

  const q = norm(query);

  const filtered = useMemo(() => {
    if (!q) return products;
    return products.filter((p) => {
      const hay = `${p.title}\n${p.blurb}\n${p.lore.join(" ")}\n${p.key}`;
      return norm(hay).includes(q);
    });
  }, [products, q]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm font-semibold text-white/85">Browse</div>
          <div className="text-xs text-white/50">Search title, lore, or item keys.</div>
        </div>
        <div className="w-full sm:w-72">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search…" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {filtered.map((p) => (
          <ProductCard
            key={p.key}
            product={p}
            currencySymbol={currencySymbol}
            featured={featuredKeys?.includes(p.key)}
          />
        ))}
      </div>
    </div>
  );
}
