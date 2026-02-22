"use server";

import { z } from "zod";
import { requireRole } from "@/lib/session";
import { getSiteSettings } from "@/lib/settings";
import { updateSettingsAction } from "@/app/admin/settings/actions";

const schema = z.object({
  configJson: z.string().min(2),
});

export async function saveDesignConsoleAction(input: z.infer<typeof schema>) {
  await requireRole(["ADMIN"]);
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid design console payload");

  const next = JSON.parse(parsed.data.configJson);
  const settings = await getSiteSettings();
  const theme = { ...((settings.theme as any) ?? {}), designConsole: next };
  const store = { ...((settings.store as any) ?? {}) };

  await updateSettingsAction({
    themeJson: JSON.stringify(theme),
    storeJson: JSON.stringify(store),
  });
}
