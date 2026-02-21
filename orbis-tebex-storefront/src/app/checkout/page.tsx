"use client";

import Script from "next/script";
import { useSearchParams } from "next/navigation";

export default function CheckoutPage() {
  const sp = useSearchParams();
  const ident = sp.get("ident");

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
        </div>
        <a className="text-sm text-white/70 hover:text-white" href="/cart">Back to cart</a>
      </div>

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
    </div>
  );
}
