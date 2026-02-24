"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { BlocksRenderer } from "@/components/blocks/renderer";
import { BlockBuilderEditor } from "@/components/block-builder-editor";
import type { Block } from "@/lib/blocks";
import { scanCompliance } from "@/lib/compliance";

type StudioPageEditorClientProps = {
  page: {
    id: string;
    slug: string;
    title: string;
    kind: string;
    status: string;
    updatedAtIso: string;
  };
  revisions: Array<{
    id: string;
    createdAtIso: string;
    createdByLabel: string;
  }>;
  initialJson: string;
  initialPreviewBlocks: Block[];
  initialPreviewError: string | null;
  mediaAssets: Array<{ id: string; url: string; alt: string; assetType: string }>;
  tebexPackages: Array<{ key: string; title: string }>;
  complianceMode: "warn" | "block";
  complianceBlockedPhrases: string[];
  complianceSafeSnippets: string[];
  onSubmit: (formData: FormData) => Promise<void>;
  onRollback: (formData: FormData) => Promise<void>;
};

export function StudioPageEditorClient({
  page,
  revisions,
  initialJson,
  initialPreviewBlocks,
  initialPreviewError,
  mediaAssets,
  tebexPackages,
  complianceMode,
  complianceBlockedPhrases,
  complianceSafeSnippets,
  onSubmit,
  onRollback,
}: StudioPageEditorClientProps) {
  const [previewBlocks, setPreviewBlocks] = useState<Block[]>(initialPreviewBlocks);
  const [previewError, setPreviewError] = useState<string | null>(initialPreviewError);
  const [showThirds, setShowThirds] = useState(false);
  const [showSafeArea, setShowSafeArea] = useState(false);
  const [showScanHints, setShowScanHints] = useState(false);
  const [precisionMode, setPrecisionMode] = useState(false);

  const warnings = precisionMode
    ? [
        previewBlocks.filter((b) => b.type === "CTA").length > 1
          ? "More than one CTA block detected. Keep one dominant CTA above the fold."
          : null,
        previewBlocks.some((b) => b.type === "Hero" && (!b.ctaLabel || !b.ctaHref))
          ? "Hero block missing CTA label or URL."
          : null,
        previewBlocks.some((b) => b.type === "Gallery" && b.imageUrls.length === 0)
          ? "Gallery block has no images."
          : null,
      ].filter(Boolean) as string[]
    : [];

  const complianceScan = scanCompliance(previewBlocks, complianceBlockedPhrases);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-2xl font-semibold">Edit store page/panel</div>
          <div className="mt-1 text-sm text-white/60">
            Model: <span className="font-mono">{page.kind}</span> • Status: <span className="font-mono">{page.status === "DRAFT" ? "UNPUBLISHED_CHANGES" : page.status}</span> • Updated {new Date(page.updatedAtIso).toLocaleString()}
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardContent className="space-y-4">
            <form action={onSubmit} className="space-y-4">
              <input type="hidden" name="id" value={page.id} />
              <div className="space-y-1">
                <div className="text-xs text-white/60">Title</div>
                <Input name="title" defaultValue={page.title} />
              </div>
              <div className="space-y-1">
                <div className="text-xs text-white/60">Slug</div>
                <Input name="slug" defaultValue={page.slug} />
              </div>
              <div className="space-y-1">
                <div className="text-xs text-white/60">Content model</div>
                <select name="kind" defaultValue={page.kind} className="h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white">
                  <option value="STORE_HOME">store_home</option>
                  <option value="STORE_CATEGORY">store_category</option>
                  <option value="STORE_PACKAGE">store_package</option>
                  <option value="POLICY">policy</option>
                  <option value="SUPPORT">support</option>
                </select>
              </div>

              <BlockBuilderEditor
                name="blocksJson"
                initialJson={initialJson}
                mediaAssets={mediaAssets}
                tebexPackages={tebexPackages}
                onPreviewChange={(next) => {
                  setPreviewBlocks(next.blocks);
                  setPreviewError(next.error);
                }}
              />

              <div className="flex flex-wrap gap-2">
                <Button type="submit" name="intent" value="save" variant="subtle">
                  Save unpublished changes
                </Button>
                <Button type="submit" name="intent" value="publish">
                  Publish
                </Button>
              </div>

              <label className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-white/70">
                <input type="checkbox" name="complianceAck" className="mt-0.5" />
                <span>
                  I confirm this page follows EULA-safe monetization rules (no pay-to-win, no gambling framing, no competitive advantage wording).
                </span>
              </label>
            </form>

            <div className="text-xs text-white/45">
Milestone 5 in progress: media asset browser integration is now available in image-capable blocks.
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-white/70">
              <div className="font-semibold text-white/85">Compliance scanner</div>
              <div className="mt-1">Mode: <span className="font-mono">{complianceMode}</span></div>
              <div className="mt-1">Matched phrases: {complianceScan.hits.length ? complianceScan.hits.join(", ") : "none"}</div>
            </div>
            <div className="rounded-xl border border-emerald-300/20 bg-emerald-300/10 p-3 text-xs text-emerald-100">
              <div className="font-semibold">Safe copy snippets</div>
              <ul className="mt-1 list-disc pl-4">
                {complianceSafeSnippets.map((snippet) => (
                  <li key={snippet}>{snippet}</li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-white/85">Preview (live)</div>
              <div className="flex flex-wrap gap-2 text-xs text-white/70">
                <label className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1">
                  <input type="checkbox" checked={showThirds} onChange={(e) => setShowThirds(e.target.checked)} />
                  Thirds
                </label>
                <label className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1">
                  <input type="checkbox" checked={showSafeArea} onChange={(e) => setShowSafeArea(e.target.checked)} />
                  Safe area
                </label>
                <label className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1">
                  <input type="checkbox" checked={showScanHints} onChange={(e) => setShowScanHints(e.target.checked)} />
                  F/Z hints
                </label>
                <label className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1">
                  <input type="checkbox" checked={precisionMode} onChange={(e) => setPrecisionMode(e.target.checked)} />
                  Precision mode
                </label>
              </div>
            </div>
            {warnings.length ? (
              <div className="rounded-xl border border-amber-300/20 bg-amber-300/10 p-3 text-xs text-amber-100">
                <div className="font-semibold">Precision warnings</div>
                <ul className="mt-1 list-disc pl-4">
                  {warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {previewError ? (
              <div className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-100">{previewError}</div>
            ) : (
              <div
                className="relative rounded-xl border border-white/10 p-2"
                style={
                  precisionMode
                    ? {
                        backgroundImage:
                          "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
                        backgroundSize: "8px 8px",
                      }
                    : undefined
                }
              >
                <BlocksRenderer blocks={previewBlocks} />
                {showThirds ? (
                  <div className="pointer-events-none absolute inset-2 rounded-xl border border-cyan-300/20">
                    <div className="absolute left-1/3 top-0 h-full w-px bg-cyan-300/30" />
                    <div className="absolute left-2/3 top-0 h-full w-px bg-cyan-300/30" />
                    <div className="absolute top-1/3 left-0 h-px w-full bg-cyan-300/30" />
                    <div className="absolute top-2/3 left-0 h-px w-full bg-cyan-300/30" />
                  </div>
                ) : null}
                {showSafeArea ? <div className="pointer-events-none absolute inset-8 rounded-xl border-2 border-dashed border-emerald-300/35" /> : null}
                {showScanHints ? (
                  <div className="pointer-events-none absolute inset-2">
                    <div className="absolute left-4 top-4 text-[10px] uppercase tracking-wide text-fuchsia-200/80">F scan</div>
                    <div className="absolute right-4 bottom-4 text-[10px] uppercase tracking-wide text-fuchsia-200/80">Z scan</div>
                  </div>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-3">
          <div className="text-sm font-semibold text-white/85">Recent revisions</div>
          {!revisions.length ? (
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white/60">No revisions yet.</div>
          ) : (
            <div className="space-y-2">
              {revisions.map((revision) => (
                <form key={revision.id} action={onRollback} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                  <input type="hidden" name="pageId" value={page.id} />
                  <input type="hidden" name="revisionId" value={revision.id} />
                  <div>
                    <div className="text-sm text-white/85">{new Date(revision.createdAtIso).toLocaleString()}</div>
                    <div className="text-xs text-white/50">By {revision.createdByLabel}</div>
                  </div>
                  <Button type="submit" variant="subtle" size="sm" className="ml-auto">
                    Roll back to this revision
                  </Button>
                </form>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
