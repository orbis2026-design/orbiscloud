"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { McLore } from "@/components/mc-lore";
import { cn } from "@/lib/cn";
import { getIdentity } from "@/lib/identity";
import type { StoreRarity } from "@/components/store-item-card";

type ModalItemLine = { title: string; subtitle?: string };

export type AddToCartModalState =
  | null
  | {
      kind: "item";
      key: string;
      title: string;
      rarity: StoreRarity;
      priceLabel: string | null;
      lore: string[];
      iconUrl?: string;
      blurb?: string;
      maxQty?: number;
      tag?: { label: string; tone?: "muted" | "good" | "hot" | "value" };
    }
  | {
      kind: "bundle";
      key: string;
      title: string;
      rarity: StoreRarity;
      priceLabel: string | null;
      lore: string[];
      iconUrl?: string;
      blurb?: string;
      tag?: { label: string; tone?: "muted" | "good" | "hot" | "value" };
      lines: ModalItemLine[];
    };

export function AddToCartModal({
  state,
  busy,
  onClose,
  onConfirm,
}: {
  state: AddToCartModalState;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (opts: { qty: number; goToCart: boolean }) => Promise<void>;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (state?.kind === "item") setQty(1);
  }, [state?.key]);

  const id = useMemo(() => (typeof window === "undefined" ? null : getIdentity()), [state?.key]);

  const missingReceiver = !id;
  const next = encodeURIComponent(pathname || "/");
  const linkHref = `/link?next=${next}`;

  if (!state) return null;

  const maxQty = state.kind === "item" ? Math.max(1, state.maxQty ?? 1) : 1;

  function clamp(n: number) {
    return Math.max(1, Math.min(maxQty, n));
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <div className="relative w-full max-w-xl rounded-3xl border border-white/10 bg-card p-6 shadow-soft">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wide text-white/55">
              {state.kind === "bundle" ? "Bundle" : "Item"}
            </div>
            <div className="mt-1 flex items-center gap-3">
              {state.iconUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={state.iconUrl} alt="" className="h-10 w-10 rounded-2xl border border-white/10 object-cover" />
              ) : (
                <div className="grid h-10 w-10 place-items-center rounded-2xl border border-white/10 bg-black/20 text-sm font-semibold text-white/80">
                  {state.title.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-lg font-semibold">{state.title}</div>
                <div className="mt-0.5 text-sm text-white/70">
                  {state.priceLabel ? state.priceLabel : "—"}
                  {state.blurb ? <span className="text-white/55"> · {state.blurb}</span> : null}
                </div>
              </div>
            </div>
          </div>

          <button
            className={cn(
              "rounded-full border border-white/10 bg-black/10 px-3 py-2 text-sm text-white/70 hover:text-white",
              busy ? "opacity-60" : ""
            )}
            onClick={busy ? undefined : onClose}
          >
            ✕
          </button>
        </div>

        <div className="mt-4">
          <div className="rounded-2xl border border-white/10 bg-black/15 p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-white/55">Receiver</div>
                {id ? (
                  <div className="mt-1 text-sm text-white/80">
                    <span className="font-semibold text-white/90">{id.ign}</span>
                    <span className="text-white/55"> · {id.uuid}</span>
                  </div>
                ) : (
                  <div className="mt-1 text-sm text-white/70">Not set</div>
                )}
              </div>
              <Button
                variant={id ? "ghost" : "default"}
                onClick={() => router.push(linkHref)}
                disabled={busy}
              >
                {id ? "Change" : "Link"}
              </Button>
            </div>
          </div>
        </div>

        {state.kind === "item" && maxQty > 1 ? (
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-white/10 bg-black/10 p-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-white/55">Quantity</div>
              <div className="mt-1 text-sm text-white/80">Max {maxQty}</div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={() => setQty((v) => clamp(v - 1))} disabled={busy || qty <= 1}>
                –
              </Button>
              <div className="w-10 text-center text-sm font-semibold">{qty}</div>
              <Button variant="ghost" onClick={() => setQty((v) => clamp(v + 1))} disabled={busy || qty >= maxQty}>
                +
              </Button>
            </div>
          </div>
        ) : null}

        {state.kind === "bundle" && state.lines?.length ? (
          <div className="mt-4 rounded-2xl border border-white/10 bg-black/10 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-white/55">Included</div>
            <div className="mt-2 space-y-2">
              {state.lines.map((l, idx) => (
                <div key={idx} className="flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0 truncate text-white/85">{l.title}</div>
                  {l.subtitle ? <div className="text-xs text-white/55">{l.subtitle}</div> : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-white/55">Lore</div>
          <div className="mt-2">
            <McLore lines={state.lore} />
          </div>
        </div>

        {missingReceiver ? (
          <div className="mt-4 rounded-2xl border border-amber-400/20 bg-amber-400/10 p-4 text-sm text-amber-100/90">
            Link your account to set a receiver. This prevents mis-deliveries and reduces support tickets.
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="ghost" onClick={busy ? undefined : onClose}>
            Continue shopping
          </Button>
          <Button
            onClick={() => onConfirm({ qty, goToCart: false })}
            disabled={busy || missingReceiver}
          >
            {busy ? "Adding…" : "Add to cart"}
          </Button>
          <Button
            variant="outline"
            onClick={() => onConfirm({ qty, goToCart: true })}
            disabled={busy || missingReceiver}
          >
            {busy ? "Adding…" : "Add + go to cart"}
          </Button>
        </div>
      </div>
    </div>
  );
}
