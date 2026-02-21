"use client";

import Script from "next/script";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { SiteConfig } from "@/lib/site-config";
import { ReceiverBanner } from "@/components/receiver-banner";
import { DeliveryPanel } from "@/components/delivery-panel";

export default function CheckoutClient() {
  const sp = useSearchParams();
  const ident = sp.get("ident");
  const [cfg, setCfg] = useState<SiteConfig | null>(null);

  useEffect(() => {
    fetch("/api/site-config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setCfg(j))
      .catch(() => {});
  }, []);

  if (!ident) {
    return (
      <div className="rounded-3xl border border-white/10 bg-card p-6">
        Missing basket ident. Go to the store and add an item first.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Checkout</h1>
          <p className="text-sm text-white/70">Embedded Tebex checkout (keeps the Orbis feel).</p>
          {(cfg as any)?.orbs?.enabled !== false && (cfg as any)?.orbs?.note ? (
            <p className="mt-2 text-xs text-white/55">{(cfg as any).orbs.note}</p>
          ) : null}
        </div>
        <a className="text-sm text-white/70 hover:text-white" href="/cart">
          Back to cart
        </a>
      </div>

      <ReceiverBanner compact />

      <Script src="https://js.tebex.io/v/1.js" strategy="afterInteractive" />

      <div className="rounded-3xl border border-white/10 bg-card p-3">
        {/* Tebex Web Component */}
        {/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */}
        {/* @ts-ignore */}
        <tebex-checkout inline ident={ident} height="820"></tebex-checkout>
      </div>

      <div className="rounded-3xl border border-white/10 bg-card p-6">
        <div className="text-sm text-white/70">Basket ident</div>
        <code className="mt-2 block rounded-xl border border-white/10 bg-black/20 p-3 text-sm">{ident}</code>
      </div>

      <DeliveryPanel cfg={cfg} />
    </div>
  );
}
