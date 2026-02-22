import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { syncTebexCatalogAction, updateProductImageAction } from "./actions";

export default async function AdminCatalogPage() {
  const [totalProducts, tebexProducts, recent] = await Promise.all([
    prisma.product.count(),
    prisma.product.count({ where: { tebexPackageId: { not: null } } }),
    prisma.product.findMany({
      where: { tebexPackageId: { not: null } },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: { key: true, title: true, category: true, orbsPrice: true, imageUrl: true, tebexPackageId: true, updatedAt: true },
    }),
  ]);

  async function syncAction() {
    "use server";
    await syncTebexCatalogAction();
  }

  async function updateImageAction(formData: FormData) {
    "use server";
    const key = String(formData.get("key") ?? "");
    const imageUrl = String(formData.get("imageUrl") ?? "");
    await updateProductImageAction({ key, imageUrl });
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Catalog Sync</div>
        <div className="mt-1 text-sm text-white/60">Sync Tebex packages into local Product rows (idempotent upsert).</div>
      </div>

      <Card>
        <CardContent className="space-y-3">
          <div className="text-sm text-white/70">Products in DB: {totalProducts} · Tebex-backed: {tebexProducts}</div>
          <form action={syncAction}>
            <Button type="submit" variant="subtle">Sync catalog now</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2">
          <div className="text-sm font-semibold text-white/85">Recent Tebex-backed products</div>
          {recent.length ? (
            recent.map((p) => (
              <div key={p.key} className="rounded-xl border border-white/10 bg-black/20 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm text-white/85">{p.title}</div>
                    <div className="text-xs text-white/55">{p.category} · tebexPackageId={p.tebexPackageId}</div>
                  </div>
                  <div className="text-xs text-white/45">{p.orbsPrice} · {new Date(p.updatedAt).toLocaleString()}</div>
                </div>
                <form action={updateImageAction} className="mt-3 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="key" value={p.key} />
                  <input
                    name="imageUrl"
                    defaultValue={p.imageUrl ?? ""}
                    placeholder="https://..."
                    className="h-9 min-w-[260px] flex-1 rounded-xl border border-white/10 bg-white/5 px-3 text-xs text-white/80"
                  />
                  <Button type="submit" size="sm" variant="subtle">Save image</Button>
                </form>
              </div>
            ))
          ) : (
            <div className="text-sm text-white/60">No synced Tebex products yet.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
