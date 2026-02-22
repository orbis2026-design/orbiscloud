import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs/promises";
import { getServerEnv } from "@/lib/env";

export type StoredMedia = {
  publicUrl: string;
  storagePath: string;
};

export type UploadParams = {
  fileName: string;
  mimeType: string;
  body: Buffer;
};

export interface MediaStorage {
  upload(params: UploadParams): Promise<StoredMedia>;
}

class LocalMediaStorage implements MediaStorage {
  async upload({ fileName, body }: UploadParams): Promise<StoredMedia> {
    const relPath = `/uploads/${fileName}`;
    const absPath = path.join(process.cwd(), "public", "uploads", fileName);

    await fs.mkdir(path.dirname(absPath), { recursive: true });
    await fs.writeFile(absPath, body);

    return { publicUrl: relPath, storagePath: absPath };
  }
}

class S3MediaStorage implements MediaStorage {
  constructor(
    private readonly bucket: string,
    private readonly publicBaseUrl: string,
    region: string,
    endpoint?: string,
  ) {
    this.region = region;
    this.endpoint = endpoint;
  }

  private readonly region: string;
  private readonly endpoint?: string;

  async upload({ fileName, mimeType, body }: UploadParams): Promise<StoredMedia> {
    const { PutObjectCommand, S3Client } = await import("@aws-sdk/client-s3");
    const client = new S3Client({
      region: this.region,
      endpoint: this.endpoint || undefined,
      forcePathStyle: !!this.endpoint,
    });

    const key = `uploads/${fileName}`;
    await client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: mimeType,
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );

    return {
      publicUrl: `${this.publicBaseUrl.replace(/\/$/, "")}/${key}`,
      storagePath: `s3://${this.bucket}/${key}`,
    };
  }
}

export function buildMediaFileName(mimeType: string): string {
  return `${crypto.randomUUID()}${extFromMime(mimeType)}`;
}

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

export function getMediaStorage(): MediaStorage {
  const env = getServerEnv();

  if (env.MEDIA_STORAGE_DRIVER === "s3") {
    if (!env.MEDIA_S3_BUCKET || !env.MEDIA_S3_PUBLIC_BASE_URL || !env.MEDIA_S3_REGION) {
      throw new Error("MEDIA_STORAGE_DRIVER=s3 requires MEDIA_S3_BUCKET, MEDIA_S3_REGION, and MEDIA_S3_PUBLIC_BASE_URL");
    }

    return new S3MediaStorage(env.MEDIA_S3_BUCKET, env.MEDIA_S3_PUBLIC_BASE_URL, env.MEDIA_S3_REGION, env.MEDIA_S3_ENDPOINT);
  }

  return new LocalMediaStorage();
}
