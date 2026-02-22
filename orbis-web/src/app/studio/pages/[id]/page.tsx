import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { BlocksSchema } from "@/lib/blocks";
import { saveDraftAction, publishAction, rollbackToRevisionAction } from "@/app/studio/pages/[id]/actions";
import { StudioPageEditorClient } from "@/components/studio-page-editor-client";

function pretty(obj: unknown) {
  return JSON.stringify(obj, null, 2);
}

export default async function PageEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [page, revisions, media] = await Promise.all([
    prisma.page.findUnique({
      where: { id },
      select: { id: true, slug: true, title: true, status: true, draftBlocks: true, updatedAt: true },
    }),
    prisma.pageRevision.findMany({
      where: { pageId: id },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, createdAt: true, createdBy: { select: { username: true, email: true } } },
    }),
    prisma.media.findMany({
      orderBy: { createdAt: "desc" },
      take: 60,
      select: { id: true, url: true, alt: true },
    }),
  ]);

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

  async function rollbackAction(formData: FormData) {
    "use server";
    const pageId = String(formData.get("pageId") ?? "");
    const revisionId = String(formData.get("revisionId") ?? "");
    await rollbackToRevisionAction({ pageId, revisionId });
  }

  return (
    <StudioPageEditorClient
      page={{
        id: page.id,
        slug: page.slug,
        title: page.title,
        status: page.status,
        updatedAtIso: page.updatedAt.toISOString(),
      }}
      revisions={revisions.map((r) => ({
        id: r.id,
        createdAtIso: r.createdAt.toISOString(),
        createdByLabel: r.createdBy?.username || r.createdBy?.email || "Unknown",
      }))}
      initialJson={initialJson}
      initialPreviewBlocks={previewBlocks}
      initialPreviewError={previewError}
      mediaAssets={media.map((item) => ({ id: item.id, url: item.url, alt: item.alt ?? "" }))}
      onSubmit={formAction}
      onRollback={rollbackAction}
    />
  );
}
