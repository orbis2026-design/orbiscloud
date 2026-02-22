"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { auditLog } from "@/lib/audit";

const createSchema = z.object({
  slug: z.string().min(2).max(64).regex(/^[a-z0-9-]+$/),
  title: z.string().min(1).max(120),
});

export async function createPageAction(input: z.infer<typeof createSchema>) {
  const session = await requireRole(["EDITOR", "ADMIN"]);
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid createPage input");

  const page = await prisma.page.create({
    data: {
      slug: parsed.data.slug,
      title: parsed.data.title,
      status: "DRAFT",
      draftBlocks: [],
      createdById: session.user!.id,
      updatedById: session.user!.id,
    },
  });

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action: "studio.page.create",
    targetType: "page",
    targetId: page.id,
    metadata: { slug: page.slug },
  });

  return page.id;
}
