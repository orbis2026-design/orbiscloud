"use server";

import { z } from "zod";
import { requireOwnerStepUp, requireRole } from "@/lib/session";
import { writeSourceFile } from "@/lib/source-editor";
import { auditLog } from "@/lib/audit";

const saveSchema = z.object({
  filePath: z.string().min(1),
  content: z.string(),
});

export async function saveSourceFileAction(input: z.infer<typeof saveSchema>) {
  const session = await requireRole(["ADMIN"]);
  await requireOwnerStepUp({ scope: "OWNER", destructive: true });
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid payload");

  await writeSourceFile(parsed.data.filePath, parsed.data.content);

  await auditLog({
    actorUserId: session.user?.id ?? null,
    actorEmail: session.user?.email ?? null,
    action: "admin.code.save",
    targetType: "source_file",
    targetId: parsed.data.filePath,
    metadata: { bytes: Buffer.byteLength(parsed.data.content, "utf8") },
  });
}
