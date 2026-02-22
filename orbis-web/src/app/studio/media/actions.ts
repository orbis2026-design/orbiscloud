"use server";

import { requireRole } from "@/lib/session";
import { prisma } from "@/lib/db";
import { auditLog } from "@/lib/audit";
import { buildMediaFileName, getMediaStorage } from "@/lib/media-storage";

const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export async function uploadMediaAction(formData: FormData) {
  const session = await requireRole(["EDITOR", "ADMIN"]);

  const file = formData.get("file");
  const alt = String(formData.get("alt") ?? "").slice(0, 200);

  if (!(file instanceof File)) throw new Error("Missing file");
  if (!ALLOWED.has(file.type)) throw new Error("Unsupported file type");
  if (file.size > 3_000_000) throw new Error("File too large (max 3MB)");

  const fileName = buildMediaFileName(file.type);
  const mediaStorage = getMediaStorage();
  const body = Buffer.from(await file.arrayBuffer());
  const uploaded = await mediaStorage.upload({
    fileName,
    mimeType: file.type,
    body,
  });

  const row = await prisma.media.create({
    data: {
      url: uploaded.publicUrl,
      path: uploaded.storagePath,
      mime: file.type,
      size: file.size,
      alt,
      createdById: session.user!.id,
    },
  });

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action: "studio.media.upload",
    targetType: "media",
    targetId: row.id,
    metadata: { url: row.url, size: row.size, mime: row.mime },
  });

  return row.id;
}
