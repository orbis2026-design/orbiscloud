import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";

export type ProductRow = {
  id: string;
  key: string;
  category: string;
  title: string;
  blurb: string;
  lore: string[];
  rarity: string;
  orbsPrice: number;
  imageUrl?: string;
  tebexPackageId?: string;
  active: boolean;
};

const productCoreSelect = {
  id: true,
  key: true,
  category: true,
  title: true,
  blurb: true,
  lore: true,
  rarity: true,
  orbsPrice: true,
  tebexPackageId: true,
  active: true,
} as const;

function normalize(r: any): ProductRow {
  return {
    id: r.id,
    key: r.key,
    category: r.category,
    title: r.title,
    blurb: r.blurb,
    lore: Array.isArray(r.lore) ? (r.lore as string[]) : [],
    rarity: r.rarity,
    orbsPrice: r.orbsPrice,
    imageUrl: typeof r.imageUrl === "string" ? r.imageUrl : undefined,
    tebexPackageId: typeof r.tebexPackageId === "string" ? r.tebexPackageId : undefined,
    active: r.active,
  };
}

export async function listActiveProductsByCategory(category: string): Promise<ProductRow[]> {
  const fetchCategory = unstable_cache(
    async () => {
      const rows = await prisma.product.findMany({
        where: { category, active: true },
        orderBy: { orbsPrice: "asc" },
        select: productCoreSelect,
      });
      return rows.map(normalize);
    },
    ["products-by-category", category],
    { revalidate: 60, tags: ["products"] },
  );

  return fetchCategory();
}

export async function listActiveCategories(): Promise<string[]> {
  const rows = await prisma.product.findMany({
    where: { active: true },
    select: { category: true },
    distinct: ["category"],
    orderBy: { category: "asc" },
  });
  return rows.map((r) => r.category);
}

export async function getProductByKey(key: string): Promise<ProductRow | null> {
  const fetchByKey = unstable_cache(
    async () => {
      const r = await prisma.product.findUnique({ where: { key }, select: productCoreSelect });
      if (!r || !r.active) return null;
      return normalize(r);
    },
    ["product-by-key", key],
    { revalidate: 60, tags: ["products"] },
  );

  return fetchByKey();
}
