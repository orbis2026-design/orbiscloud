import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SmartLink } from "@/components/smart-link";

function asOne(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = (asOne(sp.q) || "").trim();

  const [pages, products] = q
    ? await Promise.all([
        prisma.page.findMany({
          where: {
            OR: [{ title: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }],
          },
          orderBy: { updatedAt: "desc" },
          take: 20,
          select: { id: true, slug: true, title: true, status: true },
        }),
        prisma.product.findMany({
          where: {
            active: true,
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { blurb: { contains: q, mode: "insensitive" } },
              { category: { contains: q, mode: "insensitive" } },
            ],
          },
          orderBy: { updatedAt: "desc" },
          take: 20,
          select: { key: true, title: true, category: true, blurb: true, orbsPrice: true },
        }),
      ])
    : [[], []];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Search</h1>
        <p className="mt-1 text-sm text-white/60">Search pages and store products.</p>
      </div>

      <Card>
        <CardContent>
          <form action="/search">
            <Input name="q" defaultValue={q} placeholder="Search for pages, products, or categories" />
          </form>
        </CardContent>
      </Card>

      {!q ? (
        <Card>
          <CardContent className="text-sm text-white/60">Type a query to begin.</CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardContent className="space-y-3">
              <div className="text-sm font-semibold text-white/85">Pages ({pages.length})</div>
              {pages.length ? (
                pages.map((p) => (
                  <SmartLink key={p.id} href={`/pages/${p.slug}`} className="block rounded-xl border border-white/10 bg-white/5 p-3 hover:bg-white/10">
                    <div className="text-sm font-medium">{p.title}</div>
                    <div className="text-xs text-white/55">/{p.slug} · {p.status}</div>
                  </SmartLink>
                ))
              ) : (
                <div className="text-sm text-white/55">No pages matched.</div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3">
              <div className="text-sm font-semibold text-white/85">Products ({products.length})</div>
              {products.length ? (
                products.map((p) => (
                  <SmartLink key={p.key} href={`/store?c=${encodeURIComponent(p.category)}`} className="block rounded-xl border border-white/10 bg-white/5 p-3 hover:bg-white/10">
                    <div className="text-sm font-medium">{p.title}</div>
                    <div className="text-xs text-white/55">{p.category} · {p.orbsPrice} Orbs</div>
                    {p.blurb ? <div className="mt-1 text-xs text-white/50">{p.blurb}</div> : null}
                  </SmartLink>
                ))
              ) : (
                <div className="text-sm text-white/55">No products matched.</div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
