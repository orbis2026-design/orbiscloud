import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { BlocksSchema } from "@/lib/blocks";
import { saveDraftAction, publishAction, rollbackToRevisionAction } from "@/app/studio/pages/[id]/actions";
import { StudioPageEditorClient } from "@/components/studio-page-editor-client";
import { COMPLIANCE_SAFE_SNIPPETS, getComplianceConfigFromStoreSettings } from "@/lib/compliance";
import { getSiteSettings } from "@/lib/settings";

function pretty(obj: unknown) {
  return JSON.stringify(obj, null, 2);
}

export default async function PageEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [page, revisions, media, tebexPackages, settings] = await Promise.all([
    prisma.page.findUnique({
      where: { id },
      select: { id: true, slug: true, title: true, kind: true, status: true, draftBlocks: true, updatedAt: true },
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
      select: { id: true, url: true, alt: true, assetType: true },
    }),
    prisma.product.findMany({ where: { active: true }, orderBy: { title: "asc" }, select: { key: true, title: true } }),
    getSiteSettings(),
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

  const compliance = getComplianceConfigFromStoreSettings((settings as any)?.store ?? {});

  async function formAction(formData: FormData) {
    "use server";
    const id = String(formData.get("id") ?? "");
    const title = String(formData.get("title") ?? "");
    const slug = String(formData.get("slug") ?? "");
    const blocksJson = String(formData.get("blocksJson") ?? "");
    const kind = String(formData.get("kind") ?? "STORE_HOME") as any;
    const intent = String(formData.get("intent") ?? "save");
    const complianceAck = String(formData.get("complianceAck") ?? "") === "on";

    if (intent === "publish") await publishAction({ id, title, slug, kind, blocksJson, complianceAck });
    else await saveDraftAction({ id, title, slug, kind, blocksJson });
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
        kind: page.kind,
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
      mediaAssets={media.map((item) => ({ id: item.id, url: item.url, alt: item.alt ?? "", assetType: item.assetType ?? "image" }))}
      tebexPackages={tebexPackages}
      complianceMode={compliance.mode}
      complianceBlockedPhrases={compliance.blockedPhrases}
      complianceSafeSnippets={COMPLIANCE_SAFE_SNIPPETS}
      onSubmit={formAction}
      onRollback={rollbackAction}
    />
  );
}
