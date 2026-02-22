import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";

export default async function AdminAudit() {
  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 80,
    select: { id: true, action: true, targetType: true, targetId: true, actorEmail: true, createdAt: true },
  });

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Audit</div>
        <div className="mt-1 text-sm text-white/60">A trail of sensitive operations.</div>
      </div>

      <Card>
        <CardContent className="space-y-2">
          {logs.map((l) => (
            <div key={l.id} className="flex flex-col gap-1 rounded-xl border border-white/10 bg-black/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-white/75 font-mono">{l.action}</div>
              <div className="text-xs text-white/45">
                {l.targetType}
                {l.targetId ? `:${l.targetId}` : ""} • {l.actorEmail ?? "—"} •{" "}
                {new Date(l.createdAt).toLocaleString()}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
