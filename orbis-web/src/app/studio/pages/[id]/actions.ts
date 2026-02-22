"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { BlocksSchema } from "@/lib/blocks";
import { auditLog } from "@/lib/audit";

const saveSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(120),
  slug: z.string().min(2).max(64).regex(/^[a-z0-9-]+$/),
  blocksJson: z.string().min(2),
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

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action: "studio.page.save_draft",
    targetType: "page",
    targetId: page.id,
    metadata: { slug: page.slug },
  });
}

export async function publishAction(input: z.infer<typeof saveSchema>) {
  const session = await requireRole(["EDITOR", "ADMIN"]);
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid publish input");

  const blocks = parseBlocks(parsed.data.blocksJson);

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

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action: "studio.page.publish",
    targetType: "page",
    targetId: page.id,
    metadata: { slug: page.slug },
  });
}
