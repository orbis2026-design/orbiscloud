const KEY = "orbis_tebex_basket_ident";

export function getBasketIdent(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(KEY);
}

export function setBasketIdent(ident: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, ident);
}

export function clearBasketIdent() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
}
