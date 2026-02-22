"use server";

import { z } from "zod";
import { requireRole } from "@/lib/session";
import { getSiteSettings } from "@/lib/settings";
import { updateSettingsAction } from "@/app/admin/settings/actions";
import { designConsoleSchema } from "@/lib/design-console";

const schema = z.object({
  configJson: z.string().min(2),
});

export async function saveDesignConsoleAction(input: z.infer<typeof schema>) {
  await requireRole(["ADMIN"]);
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid design console payload");

  const nextParsed = designConsoleSchema.safeParse(JSON.parse(parsed.data.configJson));
  if (!nextParsed.success) throw new Error("Invalid design console config");
  const next = nextParsed.data;
  const settings = await getSiteSettings();
  const theme = { ...((settings.theme as any) ?? {}), designConsole: next };
  const store = { ...((settings.store as any) ?? {}) };

  await updateSettingsAction({
    themeJson: JSON.stringify(theme),
    storeJson: JSON.stringify(store),
  });
}
