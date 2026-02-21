import type { TebexCategory, TebexPackage } from "@/lib/tebex-types";
import type { RankKey } from "@/lib/brand";

const RANK_LABELS: Record<RankKey, string> = {
  cirrus: "Cirrus",
  cumulus: "Cumulus",
  stratus: "Stratus",
  nimbus: "Nimbus",
  zenith: "Zenith",
};

function norm(s: string) {
  return s.trim().toLowerCase();
}

export function findRankPackage(categories: TebexCategory[], rank: RankKey): TebexPackage | null {
  const label = RANK_LABELS[rank];
  const patterns = [
    `rank: ${label}`,
    `rank - ${label}`,
    `rank ${label}`,
    label, // fallback
  ].map(norm);

  const allPackages: TebexPackage[] = [];
  for (const c of categories) {
    if (Array.isArray(c.packages)) allPackages.push(...c.packages);
  }

  // Prefer strict "Rank: X" match, then softer.
  let best: TebexPackage | undefined;

  for (const p of allPackages) {
    const name = (p.name ?? "").toString();
    if (!name) continue;
    const n = norm(name);
    if (patterns.some((x) => n === x || n.startsWith(x))) {
      if (n.startsWith(`rank:`) || n.startsWith(`rank `) || n.startsWith(`rank-`) || n.startsWith(`rank -`)) {
        return p;
      }
      best = best ?? p;
    }
  }

  return best ?? null;
}

export function pickPackagePrice(p: TebexPackage): { amount?: number; currency?: string } {
  const amount =
    (typeof p.total_price === "number" ? p.total_price : undefined) ??
    (typeof p.base_price === "number" ? p.base_price : undefined) ??
    (typeof p.price === "number" ? p.price : undefined);

  const currency = (typeof p.currency === "string" ? p.currency : undefined) ?? undefined;
  return { amount, currency };
}
