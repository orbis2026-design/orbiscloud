"use client";

import { Button } from "@/components/ui/button";
import { McLore } from "@/components/mc-lore";
import { cn } from "@/lib/cn";

export type StoreRarity = "common" | "uncommon" | "rare" | "epic" | "mythic" | "legend";
export type TagTone = "muted" | "good" | "hot" | "value";

const rarityBadge: Record<StoreRarity, string> = {
  common: "border-white/10 bg-white/5 text-white/70",
  uncommon: "border-emerald-400/20 bg-emerald-400/10 text-emerald-100",
  rare: "border-sky-400/20 bg-sky-400/10 text-sky-100",
  epic: "border-violet-400/20 bg-violet-400/10 text-violet-100",
  mythic: "border-fuchsia-400/20 bg-fuchsia-400/10 text-fuchsia-100",
  legend: "border-amber-400/20 bg-amber-400/10 text-amber-100",
};

const rarityGradient: Record<StoreRarity, { from: string; to: string }> = {
  common: { from: "#94a3b8", to: "#cbd5e1" }, // Mist
  uncommon: { from: "#22c55e", to: "#86efac" }, // Mint
  rare: { from: "#38bdf8", to: "#60a5fa" }, // Azure
  epic: { from: "#818cf8", to: "#a78bfa" }, // Violet
  mythic: { from: "#ec4899", to: "#f472b6" }, // Magenta
  legend: { from: "#fbbf24", to: "#fde68a" }, // Gold
};

function rarityLabel(r: StoreRarity) {
  if (r === "legend") return "LEGEND";
  if (r === "uncommon") return "UNCOMMON";
  if (r === "mythic") return "MYTHIC";
  return r.toUpperCase();
}

export function StoreItemCard({
  title,
  rarity,
  priceLabel,
  lore,
  tag,
  missing,
  disabled,
  loading,
  onAdd,
  ctaLabel,
  compact,
  iconUrl,
  blurb,
  gradientFrom,
  gradientTo,
}: {
  title: string;
  rarity: StoreRarity;
  priceLabel: string | null;
  lore: string[];
  tag?: { label: string; tone?: TagTone };
  missing?: boolean;
  disabled?: boolean;
  loading?: boolean;
  onAdd?: () => void;
  ctaLabel?: string;
  compact?: boolean;
  iconUrl?: string;
  blurb?: string;
  gradientFrom?: string;
  gradientTo?: string;
}) {
  const tagClasses: Record<TagTone, string> = {
    muted: "border-white/10 bg-white/5 text-white/70",
    good: "border-emerald-400/20 bg-emerald-400/10 text-emerald-100",
    hot: "border-rose-400/20 bg-rose-400/10 text-rose-100",
    value: "border-amber-400/20 bg-amber-400/10 text-amber-100",
  };

  const g = {
    from: gradientFrom || rarityGradient[rarity].from,
    to: gradientTo || rarityGradient[rarity].to,
  };

  const previewLines = compact ? 4 : lore.length;
  const shown = lore.slice(0, previewLines);
  const truncated = lore.length > shown.length;

  return (
    <div
      className="rounded-3xl p-[1px]"
      style={{ backgroundImage: `linear-gradient(90deg, ${g.from}, ${g.to})` }}
    >
      <div
        className={cn(
          "rounded-3xl border border-white/10 bg-card shadow-soft",
          compact ? "p-4" : "p-5"
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            {iconUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={iconUrl}
                alt=""
                className={cn(
                  "shrink-0 rounded-2xl border border-white/10 object-cover",
                  compact ? "h-11 w-11" : "h-12 w-12"
                )}
              />
            ) : (
              <div
                className={cn(
                  "shrink-0 grid place-items-center rounded-2xl border border-white/10 bg-black/20 font-semibold text-white/85",
                  compact ? "h-11 w-11 text-sm" : "h-12 w-12 text-base"
                )}
              >
                {title.slice(0, 1).toUpperCase()}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className={cn("truncate font-semibold", compact ? "text-sm" : "text-base")}>{title}</div>

                {tag?.label ? (
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide",
                      tagClasses[tag.tone ?? "muted"]
                    )}
                  >
                    {tag.label}
                  </span>
                ) : null}

                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide",
                    rarityBadge[rarity]
                  )}
                >
                  {rarityLabel(rarity)}
                </span>
              </div>

              <div className="mt-1 text-sm text-white/75">
                {loading ? <span className="opacity-50">Loading…</span> : priceLabel ? priceLabel : <span className="opacity-60">—</span>}
              </div>

              {blurb ? <div className="mt-2 text-xs text-white/60">{blurb}</div> : null}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              onClick={onAdd}
              disabled={disabled || missing || loading}
              className={cn(compact ? "h-9 px-3" : "h-10")}
            >
              {missing ? "Unavailable" : disabled ? "Adding…" : ctaLabel || "Buy"}
            </Button>
          </div>
        </div>

        <div className={cn(compact ? "mt-3" : "mt-4")}>
          <McLore lines={shown} />
          {truncated ? <div className="mt-1 text-xs text-white/50">…more in details</div> : null}
        </div>

        {missing ? (
          <div className="mt-3 rounded-2xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-100/90">
            Tebex package not found. Check the name mapping in <span className="font-mono">shop.categories</span>.
          </div>
        ) : null}
      </div>
    </div>
  );
}
