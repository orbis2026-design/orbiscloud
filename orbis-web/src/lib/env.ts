import { z } from "zod";

const serverSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXTAUTH_URL: z.string().url(),
  NEXTAUTH_SECRET: z.string().min(16),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().optional(),
  TEBEX_WEBSTORE_TOKEN: z.string().optional(),
  TEBEX_WEBHOOK_SECRET: z.string().optional(),
  ORBIS_CLOUD_BASE_URL: z.string().url().optional(),
  ORBIS_STOREFRONT_KEY_ID: z.string().min(1).optional(),
  ORBIS_STOREFRONT_SECRET: z.string().min(16).optional(),
  ORBIS_VAULT_MASTER_KEY: z.string().optional(),
  ORBIS_VAULT_MASTER_KEY_VERSION: z.string().optional(),
  MEDIA_STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  MEDIA_S3_BUCKET: z.string().min(1).optional(),
  MEDIA_S3_REGION: z.string().min(1).optional(),
  MEDIA_S3_ENDPOINT: z.string().url().optional(),
  MEDIA_S3_PUBLIC_BASE_URL: z.string().url().optional(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

export function getServerEnv(): ServerEnv {
  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${msg}`);
  }
  return parsed.data;
}
