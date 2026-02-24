"use client";

import { useEffect, useMemo, useState } from "react";
import type { Block } from "@/lib/blocks";
import { BlocksSchema } from "@/lib/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { CodeEditor } from "@/components/code-editor";
import { ProductPanelManager } from "@/components/product-panel-manager";

const blockTypeOptions: Array<Block["type"]> = [
  "Hero",
  "RichText",
  "CTA",
  "Grid",
  "FAQ",
  "Gallery",
  "Pricing",
  "FeatureList",
  "Notice",
  "Embed",
  "Spacer",
  "FeaturedPackages",
  "CategoryGrid",
  "PackageHero",
  "TrustBar",
  "PromoBanner",
  "StoreFAQ",
];

function defaultBlock(type: Block["type"]): Block {
  switch (type) {
    case "Hero":
      return { type, title: "Hero title", subtitle: "Optional subtitle" };
    case "RichText":
      return { type, text: "Write rich text here" };
    case "CTA":
      return { type, title: "Call to action", body: "Optional body", buttonLabel: "Learn more", buttonHref: "/" };
    case "Grid":
      return { type, items: [{ title: "Item one", body: "Description" }] };
    case "FAQ":
      return { type, items: [{ q: "Question?", a: "Answer." }] };
    case "Gallery":
      return { type, imageUrls: ["/uploads/example.png"] };
    case "Pricing":
      return { type, items: [{ title: "Starter", price: "$9", bullets: ["Feature one", "Feature two"] }] };
    case "FeatureList":
      return { type, title: "Features", items: ["Fast", "Reliable"] };
    case "Notice":
      return { type, tone: "info", text: "Status message" };
    case "Embed":
      return { type, title: "Embed", url: "https://example.com" };
    case "Spacer":
      return { type, size: 16 };
    case "FeaturedPackages":
      return { type, title: "Featured packages", panels: [] };
    case "CategoryGrid":
      return { type, title: "Shop categories", items: [{ title: "Ranks", href: "/store/category/ranks" }] };
    case "PackageHero":
      return { type, packageKey: "", headline: "Package spotlight", badges: [] };
    case "TrustBar":
      return { type, items: [{ label: "Secure checkout", value: "SSL" }] };
    case "PromoBanner":
      return { type, text: "Limited-time offer", ctaLabel: "Shop now", ctaHref: "/store" };
    case "StoreFAQ":
      return { type, title: "Frequently asked questions", items: [{ q: "How fast is delivery?", a: "Usually instant." }] };
  }
}

function toJson(blocks: Block[]): string {
  return JSON.stringify(blocks, null, 2);
}

function parseJson(raw: string): { blocks: Block[]; error: string | null } {
  try {
    const parsed = BlocksSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      return { blocks: [], error: msg };
    }
    return { blocks: parsed.data, error: null };
  } catch (error) {
    return { blocks: [], error: error instanceof Error ? error.message : "Invalid JSON" };
  }
}

function setBlockAt(blocks: Block[], index: number, next: Block): Block[] {
  return blocks.map((b, i) => (i === index ? next : b));
}

function splitLines(value: string): string[] {
  return value
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
}

export function BlockBuilderEditor({
  name,
  initialJson,
  onPreviewChange,
  mediaAssets = [],
  tebexPackages = [],
}: {
  name: string;
  initialJson: string;
  onPreviewChange?: (next: { blocks: Block[]; error: string | null }) => void;
  mediaAssets?: Array<{ id: string; url: string; alt: string; assetType: string }>;
  tebexPackages?: Array<{ key: string; title: string }>;
}) {
  const initial = useMemo(() => parseJson(initialJson), [initialJson]);
  const [blocks, setBlocks] = useState<Block[]>(initial.blocks);
  const [error, setError] = useState<string | null>(initial.error);
  const [rawMode, setRawMode] = useState(false);
  const [raw, setRaw] = useState(initialJson);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const serialized = useMemo(() => toJson(blocks), [blocks]);

  useEffect(() => {
    onPreviewChange?.({ blocks, error });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function update(next: Block[]) {
    setBlocks(next);
    setRaw(toJson(next));
    setError(null);
    onPreviewChange?.({ blocks: next, error: null });
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    update(copy);
  }

  function remove(index: number) {
    update(blocks.filter((_, i) => i !== index));
  }

  function applyRawJson() {
    const parsed = parseJson(raw);
    if (parsed.error) {
      setError(parsed.error);
      onPreviewChange?.({ blocks, error: parsed.error });
      return;
    }
    setBlocks(parsed.blocks);
    setError(null);
    onPreviewChange?.({ blocks: parsed.blocks, error: null });
  }

  function reorder(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || from >= blocks.length || to >= blocks.length) return;
    const copy = [...blocks];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    update(copy);
  }

  function setNestedError(msg: string) {
    setError(msg);
    onPreviewChange?.({ blocks, error: msg });
  }

  return (
    <div className="space-y-4">
      <input type="hidden" name={name} value={serialized} />

      <div className="flex flex-wrap items-center gap-2">
        <select
          className="h-10 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white"
          defaultValue=""
          onChange={(e) => {
            const t = e.target.value as Block["type"] | "";
            if (!t) return;
            update([...blocks, defaultBlock(t)]);
            e.currentTarget.value = "";
          }}
        >
          <option value="" disabled>
            Add block…
          </option>
          {blockTypeOptions.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>

        <Button type="button" variant="subtle" onClick={() => setRawMode((v) => !v)}>
          {rawMode ? "Back to fields" : "Raw JSON mode"}
        </Button>
      </div>

      {rawMode ? (
        <div className="space-y-2">
          <CodeEditor label="Blocks JSON" value={raw} onChange={setRaw} />
          <div className="flex gap-2">
            <Button type="button" variant="subtle" onClick={applyRawJson}>
              Apply JSON
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {blocks.map((block, idx) => (
            <div
              key={`${block.type}-${idx}`}
              draggable
              onDragStart={() => setDragFrom(idx)}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(idx);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragFrom !== null) reorder(dragFrom, idx);
                setDragFrom(null);
                setDragOver(null);
              }}
              onDragEnd={() => {
                setDragFrom(null);
                setDragOver(null);
              }}
              className={dragOver === idx ? "ring-2 ring-white/30 rounded-2xl" : ""}
            >
              <Card>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="cursor-grab text-xs text-white/50" title="Drag to reorder">
                      ⋮⋮
                    </div>
                    <div className="text-sm font-semibold">{block.type}</div>
                    <div className="ml-auto flex gap-2">
                      <Button type="button" variant="subtle" size="sm" onClick={() => move(idx, -1)} disabled={idx === 0}>
                        Up
                      </Button>
                      <Button
                        type="button"
                        variant="subtle"
                        size="sm"
                        onClick={() => move(idx, 1)}
                        disabled={idx === blocks.length - 1}
                      >
                        Down
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => remove(idx)}>
                        Remove
                      </Button>
                    </div>
                  </div>

                  {block.type === "Hero" ? (
                    <div className="grid gap-2 md:grid-cols-2">
                      <Input value={block.title} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, title: e.target.value }))} placeholder="Title" />
                      <Input value={block.subtitle ?? ""} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, subtitle: e.target.value || undefined }))} placeholder="Subtitle" />
                      <Input value={block.ctaLabel ?? ""} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, ctaLabel: e.target.value || undefined }))} placeholder="CTA label" />
                      <Input value={block.ctaHref ?? ""} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, ctaHref: e.target.value || undefined }))} placeholder="CTA href" />
                      <Input className="md:col-span-2" value={block.imageUrl ?? ""} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, imageUrl: e.target.value || undefined }))} placeholder="Image URL" />
                      {mediaAssets.length ? (
                        <select
                          className="md:col-span-2 h-10 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white"
                          value={block.imageUrl ?? ""}
                          onChange={(e) => update(setBlockAt(blocks, idx, { ...block, imageUrl: e.target.value || undefined }))}
                        >
                          <option value="">Choose from Media library…</option>
                          {mediaAssets.map((asset) => (
                            <option key={asset.id} value={asset.url}>
                              {asset.alt ? `[${asset.assetType}] ${asset.alt} — ${asset.url}` : `[${asset.assetType}] ${asset.url}`}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </div>
                  ) : null}

                  {block.type === "RichText" ? <Textarea value={block.text} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, text: e.target.value }))} /> : null}

                  {block.type === "CTA" ? (
                    <div className="grid gap-2 md:grid-cols-2">
                      <Input value={block.title} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, title: e.target.value }))} />
                      <Input value={block.body ?? ""} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, body: e.target.value || undefined }))} placeholder="Body" />
                      <Input value={block.buttonLabel ?? ""} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, buttonLabel: e.target.value || undefined }))} placeholder="Button label" />
                      <Input value={block.buttonHref ?? ""} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, buttonHref: e.target.value || undefined }))} placeholder="Button href" />
                    </div>
                  ) : null}

                  {block.type === "Notice" ? (
                    <div className="grid gap-2 md:grid-cols-2">
                      <select className="h-10 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white" value={block.tone} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, tone: e.target.value as "info" | "warn" | "success" }))}>
                        <option value="info">info</option>
                        <option value="warn">warn</option>
                        <option value="success">success</option>
                      </select>
                      <Input value={block.text} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, text: e.target.value }))} />
                    </div>
                  ) : null}

                  {block.type === "Spacer" ? <Input type="number" min={4} max={96} value={String(block.size)} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, size: Number(e.target.value || 16) }))} /> : null}

                  {block.type === "FeatureList" ? (
                    <div className="space-y-2">
                      <Input value={block.title ?? ""} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, title: e.target.value || undefined }))} placeholder="Optional title" />
                      <Textarea value={block.items.join("\n")} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, items: splitLines(e.target.value) }))} placeholder="One feature per line" />
                    </div>
                  ) : null}

                  {block.type === "Gallery" ? (
                    <div className="space-y-2">
                      <Textarea value={block.imageUrls.join("\n")} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, imageUrls: splitLines(e.target.value) }))} placeholder="One image URL per line" />
                      {mediaAssets.length ? (
                        <select
                          className="h-10 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white"
                          defaultValue=""
                          onChange={(e) => {
                            const nextUrl = e.target.value;
                            if (!nextUrl) return;
                            if (block.imageUrls.includes(nextUrl)) return;
                            update(setBlockAt(blocks, idx, { ...block, imageUrls: [...block.imageUrls, nextUrl] }));
                            e.currentTarget.value = "";
                          }}
                        >
                          <option value="">Add from Media library…</option>
                          {mediaAssets.map((asset) => (
                            <option key={asset.id} value={asset.url}>
                              {asset.alt ? `${asset.alt} — ${asset.url}` : asset.url}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </div>
                  ) : null}

                  {block.type === "Embed" ? (
                    <div className="grid gap-2 md:grid-cols-2">
                      <Input value={block.title ?? ""} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, title: e.target.value || undefined }))} placeholder="Title" />
                      <Input value={block.url} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, url: e.target.value }))} />
                    </div>
                  ) : null}

                  {block.type === "Grid" ? (
                    <Textarea
                      value={JSON.stringify(block.items, null, 2)}
                      onChange={(e) => {
                        try {
                          const items = JSON.parse(e.target.value) as Array<{ title: string; body?: string; href?: string }>;
                          update(setBlockAt(blocks, idx, { ...block, items }));
                        } catch {
                          setNestedError("Grid items must be valid JSON array");
                        }
                      }}
                    />
                  ) : null}

                  {block.type === "FAQ" ? (
                    <Textarea
                      value={JSON.stringify(block.items, null, 2)}
                      onChange={(e) => {
                        try {
                          const items = JSON.parse(e.target.value) as Array<{ q: string; a: string }>;
                          update(setBlockAt(blocks, idx, { ...block, items }));
                        } catch {
                          setNestedError("FAQ items must be valid JSON array");
                        }
                      }}
                    />
                  ) : null}

                  {block.type === "Pricing" ? (
                    <Textarea
                      value={JSON.stringify(block.items, null, 2)}
                      onChange={(e) => {
                        try {
                          const items = JSON.parse(e.target.value) as Array<{ title: string; price: string; bullets: string[] }>;
                          update(setBlockAt(blocks, idx, { ...block, items }));
                        } catch {
                          setNestedError("Pricing items must be valid JSON array");
                        }
                      }}
                    />
                  ) : null}


                  {block.type === "FeaturedPackages" ? (
                    <div className="space-y-2">
                      <Input value={block.title} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, title: e.target.value }))} placeholder="Section title" />
                      <ProductPanelManager tebexPackages={tebexPackages} value={block.panels} onChange={(panels) => update(setBlockAt(blocks, idx, { ...block, panels }))} />
                    </div>
                  ) : null}

                  {block.type === "CategoryGrid" ? (
                    <div className="space-y-2">
                      <Input value={block.title} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, title: e.target.value }))} placeholder="Section title" />
                      <Textarea value={JSON.stringify(block.items, null, 2)} onChange={(e) => {
                        try {
                          const items = JSON.parse(e.target.value) as Array<{ title: string; href: string; imageUrl?: string }>;
                          update(setBlockAt(blocks, idx, { ...block, items }));
                        } catch {
                          setNestedError("Category grid items must be valid JSON array");
                        }
                      }} />
                    </div>
                  ) : null}

                  {block.type === "PackageHero" ? (
                    <div className="grid gap-2 md:grid-cols-2">
                      <select className="h-10 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white" value={block.packageKey} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, packageKey: e.target.value }))}>
                        <option value="">Choose package key…</option>
                        {tebexPackages.map((pkg) => <option key={pkg.key} value={pkg.key}>{pkg.title} ({pkg.key})</option>)}
                      </select>
                      <Input value={block.headline ?? ""} placeholder="Headline" onChange={(e) => update(setBlockAt(blocks, idx, { ...block, headline: e.target.value || undefined }))} />
                      <Input value={block.imageUrl ?? ""} placeholder="Image URL" onChange={(e) => update(setBlockAt(blocks, idx, { ...block, imageUrl: e.target.value || undefined }))} />
                      <Input value={block.badges.join(", ")} placeholder="badges comma-separated" onChange={(e) => update(setBlockAt(blocks, idx, { ...block, badges: splitLines(e.target.value.replace(/,/g, "\n")) }))} />
                    </div>
                  ) : null}

                  {block.type === "TrustBar" ? (
                    <Textarea value={JSON.stringify(block.items, null, 2)} onChange={(e) => {
                      try {
                        const items = JSON.parse(e.target.value) as Array<{ label: string; value: string }>;
                        update(setBlockAt(blocks, idx, { ...block, items }));
                      } catch {
                        setNestedError("Trust bar items must be valid JSON array");
                      }
                    }} />
                  ) : null}

                  {block.type === "PromoBanner" ? (
                    <div className="grid gap-2 md:grid-cols-2">
                      <Input value={block.text} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, text: e.target.value }))} />
                      <Input value={block.ctaLabel ?? ""} placeholder="CTA label" onChange={(e) => update(setBlockAt(blocks, idx, { ...block, ctaLabel: e.target.value || undefined }))} />
                      <Input value={block.ctaHref ?? ""} placeholder="CTA href" onChange={(e) => update(setBlockAt(blocks, idx, { ...block, ctaHref: e.target.value || undefined }))} className="md:col-span-2" />
                    </div>
                  ) : null}

                  {block.type === "StoreFAQ" ? (
                    <div className="space-y-2">
                      <Input value={block.title} onChange={(e) => update(setBlockAt(blocks, idx, { ...block, title: e.target.value }))} />
                      <Textarea value={JSON.stringify(block.items, null, 2)} onChange={(e) => {
                        try {
                          const items = JSON.parse(e.target.value) as Array<{ q: string; a: string }>;
                          update(setBlockAt(blocks, idx, { ...block, items }));
                        } catch {
                          setNestedError("Store FAQ items must be valid JSON array");
                        }
                      }} />
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </div>
          ))}

          {!blocks.length ? <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-white/60">No blocks yet. Add your first block from the selector above.</div> : null}
        </div>
      )}

      {error ? <div className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-100">{error}</div> : null}
    </div>
  );
}
