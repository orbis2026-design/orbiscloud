  import { notFound } from "next/navigation";
  import { prisma } from "@/lib/db";
  import { Card, CardContent } from "@/components/ui/card";
  import { Input } from "@/components/ui/input";
  import { Button } from "@/components/ui/button";
  import { BlocksRenderer } from "@/components/blocks/renderer";
  import { BlocksSchema } from "@/lib/blocks";
  import { saveDraftAction, publishAction } from "@/app/studio/pages/[id]/actions";
  import { HiddenJsonEditor } from "@/components/hidden-json-editor";

  function pretty(obj: unknown) {
    return JSON.stringify(obj, null, 2);
  }

  export default async function PageEditor({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;

    const page = await prisma.page.findUnique({
      where: { id },
      select: { id: true, slug: true, title: true, status: true, draftBlocks: true, updatedAt: true },
    });

    if (!page) return notFound();

    const initialJson = pretty(page.draftBlocks);
    let previewBlocks: any[] = [];
    let previewError: string | null = null;

    try {
      const parsed = BlocksSchema.safeParse(page.draftBlocks);
      if (!parsed.success) previewError = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      else previewBlocks = parsed.data as any[];
    } catch (e: any) {
      previewError = e?.message ?? "Unknown error";
    }

    async function formAction(formData: FormData) {
      "use server";
      const id = String(formData.get("id") ?? "");
      const title = String(formData.get("title") ?? "");
      const slug = String(formData.get("slug") ?? "");
      const blocksJson = String(formData.get("blocksJson") ?? "");
      const intent = String(formData.get("intent") ?? "save");

      if (intent === "publish") await publishAction({ id, title, slug, blocksJson });
      else await saveDraftAction({ id, title, slug, blocksJson });
    }

    return (
      <div className="space-y-6">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-2xl font-semibold">Edit Page</div>
            <div className="mt-1 text-sm text-white/60">
              Status: <span className="font-mono">{page.status}</span> • Updated {new Date(page.updatedAt).toLocaleString()}
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardContent className="space-y-4">
              <form action={formAction} className="space-y-4">
                <input type="hidden" name="id" value={page.id} />
                <div className="space-y-1">
                  <div className="text-xs text-white/60">Title</div>
                  <Input name="title" defaultValue={page.title} />
                </div>
                <div className="space-y-1">
                  <div className="text-xs text-white/60">Slug</div>
                  <Input name="slug" defaultValue={page.slug} />
                </div>

                <HiddenJsonEditor
                  name="blocksJson"
                  label="Blocks JSON"
                  defaultValue={initialJson}
                  placeholder='[
  { "type": "Hero", "title": "Hello" }
]'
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
                Milestone 2 replaces this JSON editor with block controls + reorder + live preview.
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3">
              <div className="text-sm font-semibold text-white/85">Preview</div>
              {previewError ? (
                <div className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-100">{previewError}</div>
              ) : (
                <BlocksRenderer blocks={previewBlocks as any} />
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }
