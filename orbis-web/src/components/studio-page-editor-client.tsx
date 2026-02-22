"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { BlocksRenderer } from "@/components/blocks/renderer";
import { BlockBuilderEditor } from "@/components/block-builder-editor";
import type { Block } from "@/lib/blocks";

type StudioPageEditorClientProps = {
  page: {
    id: string;
    slug: string;
    title: string;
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
  mediaAssets: Array<{ id: string; url: string; alt: string }>;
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
  onSubmit,
  onRollback,
}: StudioPageEditorClientProps) {
  const [previewBlocks, setPreviewBlocks] = useState<Block[]>(initialPreviewBlocks);
  const [previewError, setPreviewError] = useState<string | null>(initialPreviewError);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-2xl font-semibold">Edit Page</div>
          <div className="mt-1 text-sm text-white/60">
            Status: <span className="font-mono">{page.status}</span> • Updated {new Date(page.updatedAtIso).toLocaleString()}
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

              <BlockBuilderEditor
                name="blocksJson"
                initialJson={initialJson}
                mediaAssets={mediaAssets}
                onPreviewChange={(next) => {
                  setPreviewBlocks(next.blocks);
                  setPreviewError(next.error);
                }}
              />

              <div className="flex flex-wrap gap-2">
                <Button type="submit" name="intent" value="save" variant="subtle">
                  Save draft
                </Button>
                <Button type="submit" name="intent" value="publish">
                  Publish
                </Button>
              </div>
            </form>

            <div className="text-xs text-white/45">
Milestone 5 in progress: media asset browser integration is now available in image-capable blocks.
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3">
            <div className="text-sm font-semibold text-white/85">Preview (live)</div>
            {previewError ? (
              <div className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-100">{previewError}</div>
            ) : (
              <BlocksRenderer blocks={previewBlocks} />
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
