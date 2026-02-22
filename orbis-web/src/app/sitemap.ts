import type { MetadataRoute } from "next";
import { prisma } from "@/lib/db";

function baseUrl() {
  return process.env.NEXTAUTH_URL || "http://localhost:3000";
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [pages, products] = await Promise.all([
    prisma.page.findMany({
      where: { status: "PUBLISHED" },
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 500,
    }),
    prisma.product.findMany({
      where: { active: true },
      select: { category: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 200,
    }),
  ]);

  const base = baseUrl();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${base}/`, lastModified: new Date() },
    { url: `${base}/store`, lastModified: new Date() },
    { url: `${base}/battle-pass`, lastModified: new Date() },
    { url: `${base}/search`, lastModified: new Date() },
    { url: `${base}/support`, lastModified: new Date() },
    { url: `${base}/privacy`, lastModified: new Date() },
    { url: `${base}/legal`, lastModified: new Date() },
  ];

  const pageRoutes = pages.map((p) => ({
    url: `${base}/pages/${encodeURIComponent(p.slug)}`,
    lastModified: p.updatedAt,
  }));

  const categories = Array.from(new Set(products.map((p) => p.category)));
  const categoryRoutes = categories.map((c) => ({
    url: `${base}/store?c=${encodeURIComponent(c)}`,
    lastModified: products.find((p) => p.category === c)?.updatedAt ?? new Date(),
  }));

  return [...staticRoutes, ...pageRoutes, ...categoryRoutes];
}
