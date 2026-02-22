import { notFound } from "next/navigation";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import { BlocksRenderer } from "@/components/blocks/renderer";
import { BlocksSchema } from "@/lib/blocks";
import { Card, CardContent } from "@/components/ui/card";

export default async function CmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const fetchPage = unstable_cache(
    async () =>
      prisma.page.findUnique({
        where: { slug },
        select: { title: true, status: true, publishedBlocks: true },
      }),
    ["published-page", slug],
    { revalidate: 60, tags: ["pages"] },
  );

  const page = await fetchPage();

  if (!page || page.status !== "PUBLISHED") return notFound();

  const parsed = BlocksSchema.safeParse(page.publishedBlocks);
  if (!parsed.success) {
    return (
      <Card>
        <CardContent className="space-y-2">
          <div className="text-2xl font-semibold">{page.title}</div>
          <div className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-100">
            Invalid published blocks.
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="text-2xl font-semibold">{page.title}</div>
      <BlocksRenderer blocks={parsed.data as any} />
    </div>
  );
}
