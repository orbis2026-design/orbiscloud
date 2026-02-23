"use server";

import { requireRole } from "@/lib/session";
import { prisma } from "@/lib/db";
import { auditLog } from "@/lib/audit";
import { buildMediaFileName, getMediaStorage } from "@/lib/media-storage";

const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const ASSET_TYPES = new Set(["image", "icon", "border", "render", "background", "sticker", "logo", "banner", "product", "texture"]);

function splitTags(value: string) {
  return value
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 20);
}

export async function uploadMediaAction(formData: FormData) {
  const session = await requireRole(["EDITOR", "ADMIN"]);

  const firstFile = formData.get("file");
  const multiFiles = [...formData.getAll("files"), ...formData.getAll("files[]")];
  const files = [firstFile, ...multiFiles].filter((x): x is File => x instanceof File && x.size > 0);
  const alt = String(formData.get("alt") ?? "").slice(0, 200);
  const assetTypeRaw = String(formData.get("assetType") ?? "image").toLowerCase();
  const assetType = ASSET_TYPES.has(assetTypeRaw) ? assetTypeRaw : "image";
  const tags = splitTags(String(formData.get("tags") ?? ""));
  const relatedCategory = String(formData.get("relatedCategory") ?? "").trim().toLowerCase() || null;
  const relatedProductKey = String(formData.get("relatedProductKey") ?? "").trim() || null;
  const focalX = Math.min(1, Math.max(0, Number(formData.get("focalX") ?? "0.5") || 0.5));
  const focalY = Math.min(1, Math.max(0, Number(formData.get("focalY") ?? "0.5") || 0.5));

  const mediaStorage = getMediaStorage();
  if (!files.length) throw new Error("Missing file(s)");

  const ids: string[] = [];
  for (const file of files) {
    if (!ALLOWED.has(file.type)) throw new Error(`Unsupported file type: ${file.type || "unknown"}`);
    if (file.size > 5_000_000) throw new Error(`File too large (max 5MB): ${file.name}`);

    const fileName = buildMediaFileName(file.type);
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
        assetType,
        tags,
        relatedCategory,
        relatedProductKey,
        focalX,
        focalY,
        createdById: session.user!.id,
      },
    });
    ids.push(row.id);
  }

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action: "admin.media.upload",
    targetType: "media",
    targetId: ids[0] ?? null,
    metadata: { count: ids.length, assetType, tags, relatedCategory, relatedProductKey },
  });

  return ids;
}
