"use client";

import { getBasketIdent, setBasketIdent } from "@/lib/cart";
import { getIdentity, type OrbisIdentity } from "@/lib/identity";
import type { TebexBasket, TebexCategory, TebexListResponse } from "@/lib/tebex-types";

type Basket = { ident: string; links?: { checkout?: string } };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => "");
    throw new Error(`API ${path} failed: ${res.status}${msg ? ` — ${msg}` : ""}`);
  }
  return res.json() as Promise<T>;
}

function requireIdentity(): OrbisIdentity {
  const existing = getIdentity();
  if (existing?.uuid && existing?.ign) return existing;

  // Storefront-only mode: identity must be selected via /link.
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.href = `/link?next=${next}`;
  throw new Error("Link required");
}

export async function ensureBasket(): Promise<Basket> {
  const existing = getBasketIdent();
  if (existing) return { ident: existing };

  const identity = requireIdentity();
  const basket = await api<Basket>("/api/tebex/basket", {
    method: "POST",
    body: JSON.stringify({ uuid: identity.uuid }),
  });

  setBasketIdent(basket.ident);
  return basket;
}

export async function fetchBasket(ident: string): Promise<TebexBasket> {
  return api<TebexBasket>(`/api/tebex/basket/${encodeURIComponent(ident)}`);
}

export async function fetchListings(): Promise<TebexCategory[]> {
  // Client-side cache to avoid refetching listings for every ShopGrid instance.
  // Tebex listings are relatively static; we refresh every few minutes.
  const now = Date.now();
  const ttlMs = 3 * 60 * 1000;

  // Use a global cache so multiple bundles/pages share it.
  const g: any = globalThis as any;
  if (g.__orbisListingsCache && now - g.__orbisListingsCache.at < ttlMs) {
    return g.__orbisListingsCache.data as TebexCategory[];
  }
  if (g.__orbisListingsInflight) {
    return g.__orbisListingsInflight as Promise<TebexCategory[]>;
  }

  g.__orbisListingsInflight = (async () => {
    const res = await api<TebexListResponse<TebexCategory[]>>("/api/tebex/listings");
    // Some responses might be raw arrays if proxied differently.
    // @ts-ignore
    const data = Array.isArray(res) ? (res as any) : (res.data ?? []);
    g.__orbisListingsCache = { at: Date.now(), data };
    g.__orbisListingsInflight = null;
    return data as TebexCategory[];
  })();

  return g.__orbisListingsInflight as Promise<TebexCategory[]>;
}

export async function addPackageToBasket(ident: string, packageId: number | string, quantity = 1) {
  return api(`/api/tebex/basket/${encodeURIComponent(ident)}/packages`, {
    method: "POST",
    body: JSON.stringify({ packageId, quantity }),
  });
}

export async function removePackageFromBasket(ident: string, packageId: number | string) {
  return api(`/api/tebex/basket/${encodeURIComponent(ident)}/packages/remove`, {
    method: "POST",
    body: JSON.stringify({ packageId }),
  });
}

export async function applyCoupon(ident: string, code: string) {
  return api(`/api/tebex/basket/${encodeURIComponent(ident)}/discounts/coupon`, {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

export async function removeCoupon(ident: string) {
  return api(`/api/tebex/basket/${encodeURIComponent(ident)}/discounts/coupon`, { method: "DELETE" });
}

export async function applyGiftCard(ident: string, code: string) {
  return api(`/api/tebex/basket/${encodeURIComponent(ident)}/discounts/giftcard`, {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

export async function removeGiftCard(ident: string) {
  return api(`/api/tebex/basket/${encodeURIComponent(ident)}/discounts/giftcard`, { method: "DELETE" });
}

export async function applyCreatorCode(ident: string, code: string) {
  return api(`/api/tebex/basket/${encodeURIComponent(ident)}/discounts/creator`, {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

export async function removeCreatorCode(ident: string) {
  return api(`/api/tebex/basket/${encodeURIComponent(ident)}/discounts/creator`, { method: "DELETE" });
}
