"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getBasketIdent } from "@/lib/cart";

export function CartLink() {
  const [hasBasket, setHasBasket] = useState(false);

  useEffect(() => {
    const i = getBasketIdent();
    setHasBasket(!!i);
  }, []);

  return (
    <Link className="relative hover:text-white" href="/cart">
      Cart
      {hasBasket ? (
        <span
          aria-label="active basket"
          className="absolute -right-2 -top-1 inline-flex h-2 w-2 rounded-full bg-white/70"
        />
      ) : null}
    </Link>
  );
}
