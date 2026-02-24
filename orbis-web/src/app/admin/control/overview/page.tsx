import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";
import { generateTraceId, getOperationalOverview } from "@/lib/control-dashboard";

export default async function ControlOverviewPage() {
  const traceId = generateTraceId("overview");
  const data = await getOperationalOverview({ traceId });

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Control Overview</div>
        <div className="mt-1 text-sm text-white/60">
          Unified operational dashboard for Cloud state, queue execution, and Tebex outcomes.
        </div>
        <div className="mt-2 font-mono text-xs text-white/45">traceId: {traceId}</div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent>
            <div className="text-xs text-white/60">Cloud Nodes</div>
            <div className="mt-1 text-2xl font-semibold">{data.cloud.servers.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <div className="text-xs text-white/60">Queue Failure Rate</div>
            <div className="mt-1 text-2xl font-semibold">
              {(data.queue.failureRate * 100).toFixed(1)}%
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <div className="text-xs text-white/60">Tebex Rejected (24h)</div>
            <div className="mt-1 text-2xl font-semibold">{data.tebex.rejected}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <div className="text-xs text-white/60">Stale Heartbeats</div>
            <div className="mt-1 text-2xl font-semibold">{data.heartbeats.staleCount}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent>
          <div className="text-sm font-semibold">Alerts</div>
          <div className="mt-3 space-y-2">
            {data.alerts.length === 0 ? (
              <div className="text-sm text-emerald-200">No active threshold alerts.</div>
            ) : (
              data.alerts.map((a) => (
                <div
                  key={a.key}
                  className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-100"
                >
                  [{a.level}] {a.message}
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <div className="text-sm font-semibold">Nodes</div>
          <div className="mt-3 grid gap-2">
            {data.cloud.servers.map((s: any) => (
              <SmartLink
                key={s.server}
                href={`/admin/control/nodes/${s.server}`}
                className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-white/80 hover:bg-black/30"
              >
                {s.server} · {s.state} · age={s.age_seconds ?? "n/a"}s
              </SmartLink>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <div className="text-sm font-semibold">Tebex reject reasons</div>
          <pre className="mt-3 overflow-auto rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-white/75">
            {JSON.stringify(data.tebex.rejectReasons, null, 2)}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
