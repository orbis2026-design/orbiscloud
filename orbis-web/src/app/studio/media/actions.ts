"use server";

import { requireRole } from "@/lib/session";
import { prisma } from "@/lib/db";
import { auditLog } from "@/lib/audit";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs/promises";

const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

function extFromMime(mime: string): string {
  switch (mime) {
    case "image/png":
      return ".png";
    case "image/jpeg":
      return ".jpg";
    case "image/webp":
      return ".webp";
    case "image/gif":
      return ".gif";
    default:
      return "";
  }
}

export async function uploadMediaAction(formData: FormData) {
  const session = await requireRole(["EDITOR", "ADMIN"]);

  const file = formData.get("file");
  const alt = String(formData.get("alt") ?? "").slice(0, 200);

  if (!(file instanceof File)) throw new Error("Missing file");
  if (!ALLOWED.has(file.type)) throw new Error("Unsupported file type");
  if (file.size > 3_000_000) throw new Error("File too large (max 3MB)");

  const ext = extFromMime(file.type);
  const id = crypto.randomUUID();
  const fileName = `${id}${ext}`;
  const relPath = `/uploads/${fileName}`;
  const absPath = path.join(process.cwd(), "public", "uploads", fileName);

  await fs.mkdir(path.dirname(absPath), { recursive: true });

  const buf = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(absPath, buf);

  const row = await prisma.media.create({
    data: {
      url: relPath,
      path: absPath,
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
