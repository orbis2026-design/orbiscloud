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
  active: boolean;
};

export async function listActiveProductsByCategory(category: string): Promise<ProductRow[]> {
  const rows = await prisma.product.findMany({
    where: { category, active: true },
    orderBy: { orbsPrice: "asc" },
  });
  return rows.map((r) => ({
    id: r.id,
    key: r.key,
    category: r.category,
    title: r.title,
    blurb: r.blurb,
    lore: Array.isArray(r.lore) ? (r.lore as any as string[]) : [],
    rarity: r.rarity,
    orbsPrice: r.orbsPrice,
    active: r.active,
  }));
}

export async function getProductByKey(key: string): Promise<ProductRow | null> {
  const r = await prisma.product.findUnique({ where: { key } });
  if (!r || !r.active) return null;
  return {
    id: r.id,
    key: r.key,
    category: r.category,
    title: r.title,
    blurb: r.blurb,
    lore: Array.isArray(r.lore) ? (r.lore as any as string[]) : [],
    rarity: r.rarity,
    orbsPrice: r.orbsPrice,
    active: r.active,
  };
}
