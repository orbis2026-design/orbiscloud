"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

function fire(event: string, props?: Record<string, unknown>) {
  // Fire-and-forget. This is intentionally lightweight.
  fetch("/api/analytics", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ event, props }),
    keepalive: true,
  }).catch(() => null);
}

export function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    // Avoid useSearchParams here to prevent SSR suspense requirements on special routes.
    const qs = typeof window !== "undefined" ? window.location.search : "";
    fire("page_view", { path: pathname + (qs || "") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return <>{children}</>;
}

export function trackAddToCart(key: string) {
  fire("add_to_cart", { key });
}

export function trackBeginCheckout() {
  fire("begin_checkout");
}
