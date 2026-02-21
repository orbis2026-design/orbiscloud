import type { TebexCategory, TebexPackage } from "@/lib/tebex-types";

function norm(s: string) {
  return s.trim().toLowerCase();
}

export function flattenPackages(categories: TebexCategory[]): TebexPackage[] {
  const out: TebexPackage[] = [];
  for (const c of categories) {
    if (c && Array.isArray((c as any).packages)) out.push(...((c as any).packages as TebexPackage[]));
  }
  return out;
}

/**
 * Finds a package by matching against a list of name patterns.
 * Matching rules:
 *  - exact match (case-insensitive)
 *  - startsWith match
 *  - contains match (last resort)
 */
export function findPackageByNamePatterns(categories: TebexCategory[], patterns: string[]): TebexPackage | null {
  const pats = patterns.map(norm).filter(Boolean);
  if (!pats.length) return null;

  const all = flattenPackages(categories);

  // exact or startsWith first
  for (const p of all) {
    const name = (p.name ?? "").toString();
    if (!name) continue;
    const n = norm(name);
    for (const pat of pats) {
      if (n === pat || n.startsWith(pat)) return p;
    }
  }

  // contains fallback
  for (const p of all) {
    const name = (p.name ?? "").toString();
    if (!name) continue;
    const n = norm(name);
    for (const pat of pats) {
      if (n.includes(pat)) return p;
    }
  }

  return null;
}

export function pickPackagePrice(p: TebexPackage): { amount?: number; currency?: string } {
  const amount =
    (typeof (p as any).total_price === "number" ? (p as any).total_price : undefined) ??
    (typeof (p as any).base_price === "number" ? (p as any).base_price : undefined) ??
    (typeof (p as any).price === "number" ? (p as any).price : undefined);

  const currency = (typeof (p as any).currency === "string" ? (p as any).currency : undefined) ?? undefined;
  return { amount, currency };
}
