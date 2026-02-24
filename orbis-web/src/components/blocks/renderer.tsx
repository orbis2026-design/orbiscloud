import React from "react";
import type { Block } from "@/lib/blocks";
import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";
import { cn } from "@/lib/ui";

export function BlocksRenderer({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-6">
      {blocks.map((b, idx) => (
        <div key={idx}>{renderBlock(b)}</div>
      ))}
    </div>
  );
}

function renderBlock(b: Block) {
  switch (b.type) {
    case "Hero":
      return (
        <Card className="overflow-hidden">
          <CardContent className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <div className="text-3xl font-semibold tracking-tight">{b.title}</div>
              {b.subtitle ? <p className="text-sm text-white/60">{b.subtitle}</p> : null}
              {b.ctaLabel && b.ctaHref ? (
                <SmartLink
                  href={b.ctaHref}
                  className="inline-flex w-fit rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-white/90"
                >
                  {b.ctaLabel}
                </SmartLink>
              ) : null}
            </div>
            {b.imageUrl ? (
              <div className="rounded-2xl border border-white/10 bg-black/20 p-2">
                {/* next/image is optional here; plain img keeps it dead simple for local uploads */}
                <img
                  src={b.imageUrl}
                  alt=""
                  className="h-48 w-full rounded-xl object-cover md:h-full"
                  loading="lazy"
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-black/20 p-6 text-sm text-white/60">
                Add <span className="font-mono">imageUrl</span> to the Hero block to show an image.
              </div>
            )}
          </CardContent>
        </Card>
      );

    case "RichText":
      return (
        <Card>
          <CardContent>
            <div className="whitespace-pre-wrap text-sm text-white/75">{b.text}</div>
          </CardContent>
        </Card>
      );

    case "CTA":
      return (
        <Card className="border-white/15 bg-white/[0.06]">
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-lg font-semibold">{b.title}</div>
              {b.body ? <div className="mt-1 text-sm text-white/60">{b.body}</div> : null}
            </div>
            {b.buttonLabel && b.buttonHref ? (
              <SmartLink
                href={b.buttonHref}
                className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-white/90"
              >
                {b.buttonLabel}
              </SmartLink>
            ) : null}
          </CardContent>
        </Card>
      );

    case "Grid":
      return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {b.items.map((it, idx) => (
            <Card key={idx} className="hover:border-white/20 hover:bg-white/[0.06]">
              <CardContent>
                <div className="text-base font-semibold">{it.title}</div>
                {it.body ? <div className="mt-1 text-sm text-white/60">{it.body}</div> : null}
                {it.href ? (
                  <div className="mt-3">
                    <SmartLink href={it.href} className="text-sm underline decoration-white/20">
                      Open
                    </SmartLink>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      );

    case "FAQ":
      return (
        <Card>
          <CardContent>
            <div className="text-sm font-semibold text-white/85">FAQ</div>
            <div className="mt-3 space-y-3">
              {b.items.map((it, idx) => (
                <div key={idx} className="rounded-xl border border-white/10 bg-black/20 p-3">
                  <div className="text-sm font-semibold">{it.q}</div>
                  <div className="mt-1 text-sm text-white/65">{it.a}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      );

    case "Gallery":
      return (
        <Card>
          <CardContent>
            <div className="text-sm font-semibold text-white/85">Gallery</div>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
              {b.imageUrls.map((u, idx) => (
                <img key={idx} src={u} alt="" className="h-40 w-full rounded-xl object-cover" loading="lazy" />
              ))}
            </div>
          </CardContent>
        </Card>
      );

    case "Pricing":
      return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {b.items.map((it, idx) => (
            <Card key={idx}>
              <CardContent>
                <div className="flex items-baseline justify-between">
                  <div className="text-base font-semibold">{it.title}</div>
                  <div className="text-sm text-white/70">{it.price}</div>
                </div>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-white/60">
                  {it.bullets.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      );

    case "FeatureList":
      return (
        <Card>
          <CardContent>
            {b.title ? <div className="text-sm font-semibold text-white/85">{b.title}</div> : null}
            <ul className={cn("mt-2 list-disc space-y-1 pl-5 text-sm text-white/60", b.title ? "" : "mt-0")}>
              {b.items.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      );

    case "Notice": {
      const toneCls =
        b.tone === "success"
          ? "border-emerald-400/20 bg-emerald-400/10"
          : b.tone === "warn"
            ? "border-amber-400/20 bg-amber-400/10"
            : "border-sky-400/20 bg-sky-400/10";
      return (
        <Card className={toneCls}>
          <CardContent>
            <div className="text-sm text-white/80">{b.text}</div>
          </CardContent>
        </Card>
      );
    }

    case "Embed":
      return (
        <Card>
          <CardContent>
            {b.title ? <div className="text-sm font-semibold text-white/85">{b.title}</div> : null}
            <div className="mt-3 overflow-hidden rounded-xl border border-white/10">
              <iframe
                src={b.url}
                title={b.title ?? "embed"}
                className="h-72 w-full"
                loading="lazy"
                sandbox="allow-scripts allow-same-origin allow-popups"
              />
            </div>
            <div className="mt-2 text-xs text-white/45">Embeds are sandboxed.</div>
          </CardContent>
        </Card>
      );

    case "Spacer":
      return <div style={{ height: b.size }} />;

    case "FeaturedPackages":
      return (
        <Card>
          <CardContent>
            <div className="text-sm font-semibold text-white/85">{b.title}</div>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {b.panels.sort((a, c) => a.order - c.order).map((panel, idx) => (
                <div key={`${panel.packageKey}-${idx}`} className="rounded-xl border border-white/10 bg-black/20 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-mono text-xs text-white/75">{panel.packageKey}</div>
                    {panel.bestValue ? <span className="rounded bg-emerald-300/20 px-2 py-0.5 text-[10px] uppercase">Best value</span> : null}
                  </div>
                  {panel.imageUrl ? <img src={panel.imageUrl} alt="" className="mt-2 h-28 w-full rounded-lg object-cover" /> : null}
                  {panel.badges.length ? <div className="mt-2 text-xs text-white/60">{panel.badges.join(" • ")}</div> : null}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      );

    case "CategoryGrid":
      return (
        <Card>
          <CardContent>
            <div className="text-sm font-semibold text-white/85">{b.title}</div>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {b.items.map((item, idx) => (
                <SmartLink key={idx} href={item.href} className="rounded-xl border border-white/10 bg-black/20 p-3 block">
                  {item.imageUrl ? <img src={item.imageUrl} alt="" className="mb-2 h-24 w-full rounded-lg object-cover" /> : null}
                  <div className="text-sm font-semibold">{item.title}</div>
                </SmartLink>
              ))}
            </div>
          </CardContent>
        </Card>
      );

    case "PackageHero":
      return (
        <Card className="overflow-hidden">
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div>
              <div className="text-xs font-mono text-white/60">{b.packageKey}</div>
              <div className="text-2xl font-semibold">{b.headline ?? "Package spotlight"}</div>
              {b.badges.length ? <div className="mt-2 text-sm text-white/60">{b.badges.join(" • ")}</div> : null}
            </div>
            {b.imageUrl ? <img src={b.imageUrl} alt="" className="h-44 w-full rounded-xl object-cover" /> : null}
          </CardContent>
        </Card>
      );

    case "TrustBar":
      return (
        <div className="grid gap-3 md:grid-cols-3">
          {b.items.map((item, idx) => (
            <Card key={idx}><CardContent><div className="text-xs text-white/60">{item.label}</div><div className="text-lg font-semibold">{item.value}</div></CardContent></Card>
          ))}
        </div>
      );

    case "PromoBanner":
      return (
        <Card className="border-fuchsia-300/20 bg-fuchsia-300/10">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-semibold">{b.text}</div>
            {b.ctaLabel && b.ctaHref ? <SmartLink href={b.ctaHref} className="rounded-lg bg-white px-3 py-1 text-xs text-slate-900">{b.ctaLabel}</SmartLink> : null}
          </CardContent>
        </Card>
      );

    case "StoreFAQ":
      return (
        <Card>
          <CardContent>
            <div className="text-sm font-semibold text-white/85">{b.title}</div>
            <div className="mt-3 space-y-3">
              {b.items.map((it, idx) => (
                <div key={idx} className="rounded-xl border border-white/10 bg-black/20 p-3">
                  <div className="text-sm font-semibold">{it.q}</div>
                  <div className="mt-1 text-sm text-white/65">{it.a}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      );


    default:
      return null;
  }
}
