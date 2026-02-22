"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/session";
import { prisma } from "@/lib/db";
import { auditLog } from "@/lib/audit";

const TebexPackageSchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().optional(),
  total_price: z.number().nullable().optional(),
  base_price: z.number().nullable().optional(),
});

const TebexCategorySchema = z.object({
  id: z.number(),
  name: z.string(),
  slug: z.string().optional(),
  packages: z.array(TebexPackageSchema).default([]),
});

const TebexListingsSchema = z.object({
  data: z.array(TebexCategorySchema),
});

const UpdateProductImageSchema = z.object({
  key: z.string().min(1),
  imageUrl: z.string().trim().max(2000).optional(),
});

function categoryToKey(raw: string) {
  return raw.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-") || "misc";
}

function centsToWhole(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

export async function syncTebexCatalogAction() {
  const session = await requireRole(["ADMIN"]);
  const token = process.env.TEBEX_WEBSTORE_TOKEN;
  if (!token) throw new Error("TEBEX_WEBSTORE_TOKEN is not configured");

  const res = await fetch(`https://headless.tebex.io/api/accounts/${token}/categories?includePackages=1`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    throw new Error(`Tebex catalog fetch failed (${res.status})`);
  }

  const json = await res.json();
  const parsed = TebexListingsSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error("Unexpected Tebex catalog response shape");
  }

  let upserted = 0;

  for (const cat of parsed.data.data) {
    const category = categoryToKey(cat.slug || cat.name);
    for (const pkg of cat.packages) {
      const key = `tebex_${pkg.id}`;
      const price = centsToWhole(pkg.total_price ?? pkg.base_price);
      const blurb = (pkg.description || "").slice(0, 400);

      await prisma.product.upsert({
        where: { key },
        update: {
          title: pkg.name,
          blurb,
          category,
          orbsPrice: price,
          tebexPackageId: String(pkg.id),
          active: true,
        },
        create: {
          key,
          title: pkg.name,
          blurb,
          category,
          rarity: "rare",
          lore: [],
          orbsPrice: price,
          tebexPackageId: String(pkg.id),
          active: true,
        },
      });

      upserted += 1;
    }
  }

  await auditLog({
    actorUserId: session.user?.id ?? null,
    actorEmail: session.user?.email ?? null,
    action: "admin.catalog.sync",
    targetType: "tebex_catalog",
    targetId: null,
    metadata: { upserted },
  });

  revalidatePath("/admin/catalog");
  revalidatePath("/store");

  return { upserted };
}


export async function updateProductImageAction(input: { key: string; imageUrl: string }) {
  const session = await requireRole(["ADMIN"]);
  const parsed = UpdateProductImageSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid product image payload");

  const imageUrl = parsed.data.imageUrl?.trim();
  await prisma.product.update({
    where: { key: parsed.data.key },
    data: { imageUrl: imageUrl ? imageUrl : null },
  });

  await auditLog({
    actorUserId: session.user?.id ?? null,
    actorEmail: session.user?.email ?? null,
    action: "admin.catalog.product-image.update",
    targetType: "product",
    targetId: parsed.data.key,
    metadata: { imageUrl: imageUrl ?? null },
  });

  revalidatePath("/admin/catalog");
  revalidatePath("/store");
  revalidatePath(`/store/package/${parsed.data.key}`);
}
