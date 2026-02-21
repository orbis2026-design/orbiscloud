"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ReceiverBanner } from "@/components/receiver-banner";
import { Input } from "@/components/ui/input";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { CartRecommendations } from "@/components/cart-recommendations";
import { DeliveryPanel } from "@/components/delivery-panel";
import { getBasketIdent, clearBasketIdent } from "@/lib/cart";
import { fetchBasket, fetchListings, removePackageFromBasket, applyCoupon, removeCoupon, applyGiftCard, removeGiftCard, applyCreatorCode, removeCreatorCode } from "@/lib/tebex-client";
import type { TebexBasket, TebexCategory } from "@/lib/tebex-types";
import { formatMoney } from "@/lib/money";
import type { SiteConfig } from "@/lib/site-config";
import { formatOrbsFromMoney } from "@/lib/orbs";
import { trackBeginCheckout } from "@/components/analytics";

export default function CartPage() {
  const [ident, setIdent] = useState<string | null>(null);
  const [basket, setBasket] = useState<TebexBasket | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [cfg, setCfg] = useState<SiteConfig | null>(null);
  const [listings, setListings] = useState<TebexCategory[] | null>(null);

  const [coupon, setCoupon] = useState("");
  const [gift, setGift] = useState("");
  const [creator, setCreator] = useState("");

  const totals = useMemo(() => {
    if (!basket) return null;
    const showOrbs = (cfg as any)?.orbs?.enabled !== false;
    return {
      base: showOrbs ? formatOrbsFromMoney(basket.base_price, basket.currency, cfg) : formatMoney(basket.base_price, basket.currency),
      tax: showOrbs ? formatOrbsFromMoney(basket.sales_tax, basket.currency, cfg) : formatMoney(basket.sales_tax, basket.currency),
      total: showOrbs ? formatOrbsFromMoney(basket.total_price, basket.currency, cfg) : formatMoney(basket.total_price, basket.currency),
    };
  }, [basket, cfg]);

  async function refresh(currentIdent: string) {
    const b = await fetchBasket(currentIdent);
    setBasket(b);
  }

  useEffect(() => {
    const i = getBasketIdent();
    setIdent(i);

    fetch("/api/site-config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setCfg(j))
      .catch(() => {});

    fetchListings()
      .then((d) => setListings(d))
      .catch(() => setListings([]));

    if (!i) return;

    refresh(i).catch((e) => {
      console.error(e);
      toast.error("Could not load your basket.");
    });
  }, []);

  async function remove(packageId: string | number | undefined) {
    if (!ident || !packageId) return;
    try {
      setBusy(String(packageId));
      await removePackageFromBasket(ident, packageId);
      await refresh(ident);
      toast.success("Removed from cart.");
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message ?? "Remove failed.");
    } finally {
      setBusy(null);
    }
  }

  async function doApply(kind: "coupon" | "gift" | "creator") {
    if (!ident) return;

    try {
      setBusy(kind);

      if (kind === "coupon") {
        await applyCoupon(ident, coupon.trim());
        setCoupon("");
        toast.success("Coupon applied.");
      } else if (kind === "gift") {
        await applyGiftCard(ident, gift.trim());
        setGift("");
        toast.success("Gift card applied.");
      } else {
        await applyCreatorCode(ident, creator.trim());
        setCreator("");
        toast.success("Creator code applied.");
      }

      await refresh(ident);
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message ?? "Could not apply code.");
    } finally {
      setBusy(null);
    }
  }

  async function doRemove(kind: "coupon" | "gift" | "creator") {
    if (!ident) return;

    try {
      setBusy(`rm:${kind}`);
      if (kind === "coupon") await removeCoupon(ident);
      if (kind === "gift") await removeGiftCard(ident);
      if (kind === "creator") await removeCreatorCode(ident);
      await refresh(ident);
      toast.success("Removed.");
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message ?? "Remove failed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold">Cart</h1>
        {ident ? (
          <button
            className="text-sm text-white/60 hover:text-white"
            onClick={() => {
              clearBasketIdent();
              setIdent(null);
              setBasket(null);
              toast.message("Basket cleared.");
            }}
          >
            Clear basket
          </button>
        ) : null}
      </div>

      <ReceiverBanner compact />

      {!ident ? (
        <div className="rounded-3xl border border-white/10 bg-card p-6">
          <p className="text-sm text-white/70">No active basket yet. Select a rank to start.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-3xl border border-white/10 bg-card p-6">
              <div className="flex items-center justify-between">
                <div className="text-sm text-white/70">Items</div>
                <button
                  className="text-sm text-white/60 hover:text-white"
                  onClick={() => refresh(ident).catch(() => toast.error("Refresh failed."))}
                >
                  Refresh
                </button>
              </div>

              <div className="mt-4 space-y-3">
                {basket?.packages?.length ? (
                  basket.packages.map((p, idx) => {
                    const id = (p.package_id ?? p.id ?? idx) as any;
                    const name = (p.name ?? `Package ${id}`).toString();
                    const qty = p.quantity ?? 1;
                    const showOrbs = (cfg as any)?.orbs?.enabled !== false;
                    const amt =
                      (typeof p.total_price === "number" ? p.total_price : undefined) ??
                      (typeof p.base_price === "number" ? p.base_price : undefined) ??
                      (typeof p.price === "number" ? p.price : undefined);
                    const price = showOrbs ? formatOrbsFromMoney(amt, basket.currency, cfg) : formatMoney(amt, basket.currency);

                    return (
                      <div
                        key={String(id)}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/20 p-4"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-white/90">{name}</div>
                          <div className="mt-1 text-xs text-white/55">
                            Qty: <span className="text-white/70">{qty}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-sm text-white/80">{price}</div>
                          <Button variant="ghost" onClick={() => remove(id)} disabled={busy === String(id)}>
                            {busy === String(id) ? "Removing…" : "Remove"}
                          </Button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-sm text-white/60">
                    Your basket is empty. Go pick a rank.
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-3xl border border-white/10 bg-card p-6">
                <div className="text-sm text-white/70">Totals</div>
                <div className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between text-white/70">
                    <span>Subtotal</span>
                    <span className="text-white/85">{totals?.base ?? "—"}</span>
                  </div>
                  <div className="flex items-center justify-between text-white/70">
                    <span>Tax</span>
                    <span className="text-white/85">{totals?.tax ?? "—"}</span>
                  </div>
                  <div className="flex items-center justify-between text-white/70">
                    <span>Total</span>
                    <span className="text-white/95 font-medium">{totals?.total ?? "—"}</span>
                  </div>
                </div>

                {(cfg as any)?.orbs?.enabled !== false && (cfg as any)?.orbs?.note ? (
                  <div className="mt-4 text-xs text-white/55">{(cfg as any).orbs.note}</div>
                ) : null}

                <div className="mt-5 flex flex-wrap gap-3">
                  <Button
                    onClick={() => {
                      trackBeginCheckout();
                      window.location.href = `/checkout?ident=${encodeURIComponent(ident)}`;
                    }}
                    disabled={!basket?.packages?.length}
                  >
                    Continue to checkout
                  </Button>
                  {basket?.links?.checkout ? (
                    <Button
                      variant="ghost"
                      onClick={() => window.open(String(basket.links?.checkout), "_blank", "noopener,noreferrer")}
                    >
                      Open checkout link
                    </Button>
                  ) : null}
                </div>

                <div className="mt-4">
                  <DeliveryPanel cfg={cfg} compact />
                </div>
              </div>



              <CartRecommendations
                ident={ident}
                cfg={cfg}
                cats={listings}
                basket={basket}
                onAdded={() => refresh(ident).catch(() => {})}
              />
              <div className="rounded-3xl border border-white/10 bg-card p-2">
                <Accordion type="single" collapsible defaultValue={undefined}>
                  <AccordionItem value="discounts">
                    <AccordionTrigger>Discounts</AccordionTrigger>
                    <AccordionContent>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <div className="text-xs uppercase tracking-wide text-white/50">Coupon</div>
                          <div className="flex gap-2">
                            <Input value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="CODE" />
                            <Button onClick={() => doApply("coupon")} disabled={busy === "coupon" || !coupon.trim()}>
                              {busy === "coupon" ? "…" : "Apply"}
                            </Button>
                          </div>
                          {basket?.coupons?.length ? (
                            <div className="flex items-center justify-between text-xs text-white/60">
                              <span>Applied: {basket.coupons.map((c) => c.code).filter(Boolean).join(", ")}</span>
                              <button className="text-white/70 hover:text-white" onClick={() => doRemove("coupon")} disabled={busy === "rm:coupon"}>
                                Remove
                              </button>
                            </div>
                          ) : null}
                        </div>

                        <div className="space-y-2">
                          <div className="text-xs uppercase tracking-wide text-white/50">Gift card</div>
                          <div className="flex gap-2">
                            <Input value={gift} onChange={(e) => setGift(e.target.value)} placeholder="GIFTCARD" />
                            <Button onClick={() => doApply("gift")} disabled={busy === "gift" || !gift.trim()}>
                              {busy === "gift" ? "…" : "Apply"}
                            </Button>
                          </div>
                          {basket?.giftcards?.length ? (
                            <div className="flex items-center justify-between text-xs text-white/60">
                              <span>Applied: {basket.giftcards.map((c) => c.code).filter(Boolean).join(", ")}</span>
                              <button className="text-white/70 hover:text-white" onClick={() => doRemove("gift")} disabled={busy === "rm:gift"}>
                                Remove
                              </button>
                            </div>
                          ) : null}
                        </div>

                        <div className="space-y-2">
                          <div className="text-xs uppercase tracking-wide text-white/50">Creator code</div>
                          <div className="flex gap-2">
                            <Input value={creator} onChange={(e) => setCreator(e.target.value)} placeholder="CREATOR" />
                            <Button onClick={() => doApply("creator")} disabled={busy === "creator" || !creator.trim()}>
                              {busy === "creator" ? "…" : "Apply"}
                            </Button>
                          </div>
                          {basket?.creator_code ? (
                            <div className="flex items-center justify-between text-xs text-white/60">
                              <span>Applied: {basket.creator_code}</span>
                              <button className="text-white/70 hover:text-white" onClick={() => doRemove("creator")} disabled={busy === "rm:creator"}>
                                Remove
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-card p-6">
            <div className="text-sm text-white/70">Basket ident</div>
            <code className="mt-2 block rounded-xl border border-white/10 bg-black/20 p-3 text-sm">{ident}</code>
          </div>
        </>
      )}
    </div>
  );
}
