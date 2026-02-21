"use client";

import { useEffect, useState } from "react";
import { getBasketIdent } from "@/lib/cart";
import { RouteLoaderLink } from "@/components/route-loading";

export function CartLink() {
  const [hasBasket, setHasBasket] = useState(false);

  useEffect(() => {
    const i = getBasketIdent();
    setHasBasket(!!i);
  }, []);

  return (
    <RouteLoaderLink className="relative hover:text-white" href="/cart">
      Cart
      {hasBasket ? (
        <span
          aria-label="active basket"
          className="absolute -right-2 -top-1 inline-flex h-2 w-2 rounded-full bg-white/70"
        />
      ) : null}
    </RouteLoaderLink>
  );
}
