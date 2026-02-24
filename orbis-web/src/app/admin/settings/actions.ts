"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { ensureSiteSettingsRow } from "@/lib/settings";
import { requireRole } from "@/lib/session";
import { auditLog } from "@/lib/audit";
import { revalidateTag } from "next/cache";

const jsonSchema = z.object({
  themeJson: z.string().min(2),
  storeJson: z.string().min(2),
  backgroundImageUrl: z.string().trim().max(2000).optional(),
  logoUrl: z.string().trim().max(2000).optional(),
});

function parseJson(text: string) {
  return JSON.parse(text);
}

export async function updateSettingsAction(input: z.infer<typeof jsonSchema>) {
  const session = await requireRole(["ADMIN"]);
  const parsed = jsonSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid settings input");

  const theme = parseJson(parsed.data.themeJson);
  const store = parseJson(parsed.data.storeJson);

  await ensureSiteSettingsRow();

  await prisma.siteSettings.upsert({
    where: { id: 1 },
    update: {
      theme,
      store,
      backgroundImageUrl: parsed.data.backgroundImageUrl ?? "",
      logoUrl: parsed.data.logoUrl ?? "",
      updatedById: session.user!.id,
    },
    create: {
      id: 1,
      theme,
      store,
      backgroundImageUrl: parsed.data.backgroundImageUrl ?? "",
      logoUrl: parsed.data.logoUrl ?? "",
      updatedById: session.user!.id,
    },
  });

  revalidateTag("settings");

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action: "admin.settings.update",
    targetType: "site_settings",
    targetId: "1",
  });
}
