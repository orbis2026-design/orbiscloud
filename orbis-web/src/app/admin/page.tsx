import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";

export default async function AdminDashboard() {
  const [users, pages, products, media, events24h] = await Promise.all([
    prisma.user.count(),
    prisma.page.count(),
    prisma.product.count(),
    prisma.media.count(),
    prisma.siteEvent.count({ where: { createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } }),
  ]);

  const recentEvents = await prisma.siteEvent.findMany({
    orderBy: { createdAt: "desc" },
    take: 12,
    select: { id: true, type: true, createdAt: true },
  });

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Admin Dashboard</div>
        <div className="mt-1 text-sm text-white/60">Operational snapshots and control.</div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
        <Card><CardContent><div className="text-xs text-white/60">Users</div><div className="mt-1 text-2xl font-semibold">{users}</div></CardContent></Card>
        <Card><CardContent><div className="text-xs text-white/60">Pages</div><div className="mt-1 text-2xl font-semibold">{pages}</div></CardContent></Card>
        <Card><CardContent><div className="text-xs text-white/60">Products</div><div className="mt-1 text-2xl font-semibold">{products}</div></CardContent></Card>
        <Card><CardContent><div className="text-xs text-white/60">Media</div><div className="mt-1 text-2xl font-semibold">{media}</div></CardContent></Card>
        <Card><CardContent><div className="text-xs text-white/60">Events (24h)</div><div className="mt-1 text-2xl font-semibold">{events24h}</div></CardContent></Card>
      </div>

      <Card>
        <CardContent>
          <div className="text-sm font-semibold text-white/85">Recent events</div>
          <div className="mt-3 space-y-2">
            {recentEvents.map((e) => (
              <div key={e.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-4 py-3">
                <div className="text-sm text-white/70 font-mono">{e.type}</div>
                <div className="text-xs text-white/45">{new Date(e.createdAt).toLocaleString()}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
