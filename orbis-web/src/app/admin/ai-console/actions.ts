"use server";

import { revalidateTag } from "next/cache";
import { requireOwnerStepUp, requireRole } from "@/lib/session";
import { prisma } from "@/lib/db";
import { getSiteSettings } from "@/lib/settings";
import { normalizeProvider } from "@/lib/ai-config";

export async function saveAiConfigAction(formData: FormData) {
  const session = await requireRole(["ADMIN"]);
  await requireOwnerStepUp({ scope: "OWNER" });
  const settings = await getSiteSettings();

  const provider = normalizeProvider(String(formData.get("provider") ?? "openai"));
  const model = String(formData.get("model") ?? "").trim() || "gpt-4o-mini";
  const apiKey = String(formData.get("apiKey") ?? "").trim();
  const systemPrompt =
    String(formData.get("systemPrompt") ?? "").trim() ||
    "You are an admin coding assistant for a Minecraft Tebex webstore.";

  await prisma.siteSettings.update({
    where: { id: 1 },
    data: {
      store: {
        ...(settings.store as Record<string, unknown>),
        ai: { provider, model, apiKey, systemPrompt },
      },
      updatedById: session.user?.id,
    },
  });

  revalidateTag("settings");
}
