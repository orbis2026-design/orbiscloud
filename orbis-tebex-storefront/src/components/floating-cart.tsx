"use client";

import { useEffect, useMemo, useState } from "react";
import { RouteLoaderLink } from "@/components/route-loading";
import { getBasketIdent } from "@/lib/cart";
import { fetchBasket } from "@/lib/tebex-client";
import type { TebexBasket } from "@/lib/tebex-types";
import type { SiteConfig } from "@/lib/site-config";
import { formatMoney } from "@/lib/money";
import { formatOrbsFromMoney } from "@/lib/orbs";

async function api<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error(await res.text().catch(() => ""));
  return res.json() as Promise<T>;
}

export function FloatingCart() {
  const [ident, setIdent] = useState<string | null>(null);
  const [basket, setBasket] = useState<TebexBasket | null>(null);
  const [cfg, setCfg] = useState<SiteConfig | null>(null);

  useEffect(() => {
    setIdent(getBasketIdent());

    api<SiteConfig>("/api/site-config")
      .then(setCfg)
      .catch(() => setCfg(null));
  }, []);

  useEffect(() => {
    if (!ident) {
      // When the ident is cleared (new session / storage wipe), hide the pill.
      setBasket(null);
      return;
    }
    // Narrow stateful ident to a stable string for this effect run.
    // (Prevents TS from treating it as string | null inside async closures.)
    const currentIdent = ident;
    let alive = true;

    async function refresh() {
      try {
        const b = await fetchBasket(currentIdent);
        alive && setBasket(b);
      } catch {
        alive && setBasket(null);
      }
    }

    refresh();
    const t = setInterval(refresh, 15000);

    function onStorage(e: StorageEvent) {
      if (e.key === "orbis_tebex_basket_ident") {
        const next = getBasketIdent();
        setIdent(next);
      }
    }

    window.addEventListener("storage", onStorage);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("storage", onStorage);
    };
  }, [ident]);

  const count = useMemo(() => {
    if (!basket?.packages?.length) return 0;
    return basket.packages.reduce((acc, p) => acc + (typeof p.quantity === "number" ? p.quantity : 1), 0);
  }, [basket]);

  const total = useMemo(() => {
    if (!basket) return null;
    const showOrbs = (cfg as any)?.orbs?.enabled !== false;
    return showOrbs
      ? formatOrbsFromMoney(basket.total_price, basket.currency, cfg)
      : formatMoney(basket.total_price, basket.currency);
  }, [basket, cfg]);

  if (!ident || count <= 0) return null;

  return (
    <RouteLoaderLink
      href="/cart"
      className="fixed bottom-4 right-4 z-30 rounded-full border border-white/10 bg-card/85 px-4 py-3 text-sm shadow-soft backdrop-blur hover:border-white/15"
      aria-label="Open cart"
    >
      <div className="flex items-center gap-2">
        <span className="font-semibold text-white/90">Cart</span>
        <span className="text-white/50">•</span>
        <span className="text-white/75">{count}</span>
        {total ? (
          <>
            <span className="text-white/50">•</span>
            <span className="text-white/80">{total}</span>
          </>
        ) : null}
      </div>
    </RouteLoaderLink>
  );
}
