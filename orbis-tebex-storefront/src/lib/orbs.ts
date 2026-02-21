import type { SiteConfig } from "@/lib/site-config";

export function orbsPerUnit(currency: string | undefined, cfg: SiteConfig | null | undefined): number {
  const cur = (currency || "USD").toUpperCase();
  const fromCfg = (cfg as any)?.orbs?.perCurrency?.[cur];
  if (typeof fromCfg === "number" && Number.isFinite(fromCfg) && fromCfg > 0) return fromCfg;
  // fallback
  return 100;
}

export function moneyToOrbs(amount: number | undefined, currency: string | undefined, cfg: SiteConfig | null | undefined): number | null {
  if (amount === undefined || Number.isNaN(amount)) return null;
  const rate = orbsPerUnit(currency, cfg);
  return Math.max(0, Math.round(amount * rate));
}

export function formatOrbs(orbs: number | null | undefined, cfg: SiteConfig | null | undefined): string {
  if (orbs === null || orbs === undefined || Number.isNaN(orbs as any)) return "—";
  const name = ((cfg as any)?.orbs?.name as string | undefined) ?? "Orbs";
  const symbol = ((cfg as any)?.orbs?.symbol as string | undefined) ?? "✦";
  const n = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(orbs);
  return `${n} ${symbol} ${name}`;
}

export function formatOrbsFromMoney(amount: number | undefined, currency: string | undefined, cfg: SiteConfig | null | undefined): string {
  return formatOrbs(moneyToOrbs(amount, currency, cfg), cfg);
}
