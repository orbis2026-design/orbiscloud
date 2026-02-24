"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { BlocksSchema } from "@/lib/blocks";
import { auditLog } from "@/lib/audit";
import { revalidateTag } from "next/cache";
import { getSiteSettings } from "@/lib/settings";
import { getComplianceConfigFromStoreSettings, scanCompliance } from "@/lib/compliance";

const pageKinds = ["STORE_HOME", "STORE_CATEGORY", "STORE_PACKAGE", "POLICY", "SUPPORT"] as const;

const saveSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(120),
  slug: z.string().min(2).max(64).regex(/^[a-z0-9-]+$/),
  kind: z.enum(pageKinds),
  blocksJson: z.string().min(2),
  complianceAck: z.boolean().optional(),
});

const rollbackSchema = z.object({
  pageId: z.string().min(1),
  revisionId: z.string().min(1),
});

function parseBlocks(blocksJson: string) {
  const raw = JSON.parse(blocksJson);
  const parsed = BlocksSchema.safeParse(raw);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid blocks: ${msg}`);
  }
  return parsed.data;
}

export async function saveDraftAction(input: z.infer<typeof saveSchema>) {
  const session = await requireRole(["EDITOR", "ADMIN"]);
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid saveDraft input");

  const blocks = parseBlocks(parsed.data.blocksJson);

  const page = await prisma.page.update({
    where: { id: parsed.data.id },
    data: {
      title: parsed.data.title,
      slug: parsed.data.slug,
      draftBlocks: blocks,
      updatedById: session.user!.id,
    },
  });

  await prisma.pageRevision.create({
    data: {
      pageId: page.id,
      snapshot: blocks,
      createdById: session.user!.id,
    },
  });

  revalidateTag("pages");

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action: "studio.page.save_draft",
    targetType: "page",
    targetId: page.id,
    metadata: { slug: page.slug, kind: parsed.data.kind },
  });
}

export async function publishAction(input: z.infer<typeof saveSchema>) {
  const session = await requireRole(["EDITOR", "ADMIN"]);
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid publish input");

  const blocks = parseBlocks(parsed.data.blocksJson);
  const settings = await getSiteSettings();
  const compliance = getComplianceConfigFromStoreSettings((settings as any)?.store ?? {});
  const scan = scanCompliance(blocks, compliance.blockedPhrases);

  if (!parsed.data.complianceAck) {
    throw new Error("Publishing requires compliance checklist acknowledgement");
  }

  if (compliance.mode === "block" && scan.hits.length > 0) {
    throw new Error(`Compliance scanner blocked publish. Matched phrases: ${scan.hits.join(", ")}`);
  }

  const page = await prisma.page.update({
    where: { id: parsed.data.id },
    data: {
      title: parsed.data.title,
      slug: parsed.data.slug,
      draftBlocks: blocks,
      publishedBlocks: blocks,
      status: "PUBLISHED",
      publishedAt: new Date(),
      updatedById: session.user!.id,
    },
  });

  await prisma.pageRevision.create({
    data: {
      pageId: page.id,
      snapshot: blocks,
      createdById: session.user!.id,
    },
  });

  revalidateTag("pages");

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action: "studio.page.publish",
    targetType: "page",
    targetId: page.id,
    metadata: { slug: page.slug, kind: parsed.data.kind },
  });
}

export async function rollbackToRevisionAction(input: z.infer<typeof rollbackSchema>) {
  const session = await requireRole(["EDITOR", "ADMIN"]);
  const parsed = rollbackSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid rollback input");

  const revision = await prisma.pageRevision.findFirst({
    where: { id: parsed.data.revisionId, pageId: parsed.data.pageId },
    select: { id: true, pageId: true, snapshot: true },
  });

  if (!revision) throw new Error("Revision not found");

  const blocks = BlocksSchema.parse(revision.snapshot);

  const page = await prisma.page.update({
    where: { id: parsed.data.pageId },
    data: {
      draftBlocks: blocks,
      updatedById: session.user!.id,
    },
  });

  await prisma.pageRevision.create({
    data: {
      pageId: page.id,
      snapshot: blocks,
      createdById: session.user!.id,
    },
  });

  revalidateTag("pages");

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action: "studio.page.rollback",
    targetType: "page",
    targetId: page.id,
    metadata: { revisionId: revision.id, slug: page.slug },
  });
}
