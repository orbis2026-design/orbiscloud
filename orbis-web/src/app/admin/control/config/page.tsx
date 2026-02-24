import { Card, CardContent } from "@/components/ui/card";
import { fetchConfigState } from "@/lib/orbis-cloud";
import { getControlOperabilitySnapshot } from "@/lib/control-secrets";

export default async function AdminControlConfigPage() {
  let items: Awaited<ReturnType<typeof fetchConfigState>> = [];
  let error = "";

  let snapshot: ReturnType<typeof getControlOperabilitySnapshot> | null = null;

  try {
    items = await fetchConfigState();
    snapshot = getControlOperabilitySnapshot();
  } catch (e) {
    error = e instanceof Error ? e.message : "Failed to load config state";
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Config Control</div>
        <div className="mt-1 text-sm text-white/60">
          Compare desired bundle versions against node-reported applied hashes.
        </div>
      </div>

      {error ? (
        <Card>
          <CardContent className="text-sm text-rose-300">{error}</CardContent>
        </Card>
      ) : null}


      <Card>
        <CardContent className="space-y-3">
          <div className="text-sm font-semibold">Owner/Admin key operability</div>
          {snapshot ? (
            <div className="space-y-2 text-xs text-white/75">
              <div>
                Secret source: <span className="font-mono">{snapshot.secretSource.provider}</span> via{' '}
                <span className="font-mono">{snapshot.secretSource.injectedBy}</span>
              </div>
              <div>
                Web → host active key: <span className="font-mono">{snapshot.control.activeKeyId}</span> · accepted:{' '}
                <span className="font-mono">{snapshot.control.acceptedKeyIds.join(", ")}</span> · rotated:{' '}
                <span className="font-mono">{snapshot.control.lastRotatedAt || "unknown"}</span>
              </div>
              <div>
                Web → cloud active key: <span className="font-mono">{snapshot.cloud.activeKeyId}</span> · accepted:{' '}
                <span className="font-mono">{snapshot.cloud.acceptedKeyIds.join(", ")}</span> · rotated:{' '}
                <span className="font-mono">{snapshot.cloud.lastRotatedAt || "unknown"}</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/20 p-3">
                <div className="mb-2 text-[11px] uppercase tracking-wide text-white/50">Scope coverage by host</div>
                <div className="space-y-1">
                  {Object.entries(snapshot.scopeCoverageByHost).map(([host, data]) => (
                    <div key={host} className="flex items-center justify-between">
                      <span className="font-mono">{host}</span>
                      <span className={data.covered ? "text-emerald-300" : "text-rose-300"}>
                        {data.covered ? "covered" : "missing"} · scopes={data.configuredScopeCount}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-sm text-white/60">Operability snapshot unavailable.</div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2">
          {items.length ? (
            items.map((item) => (
              <div
                key={`${item.agentType}:${item.server}`}
                className="rounded-xl border border-white/10 bg-black/20 px-4 py-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm text-white/85">
                    {item.agentType} · {item.server}
                  </div>
                  <div className={`text-xs ${item.stale ? "text-rose-300" : "text-emerald-300"}`}>
                    {item.stale ? "STALE" : "IN SYNC"}
                  </div>
                </div>
                <div className="mt-1 text-xs text-white/60">
                  Desired v{item.desiredVersion} · Applied v{item.appliedVersion || 0} · Node{" "}
                  {item.nodeId || "(none)"}
                </div>
                <div className="mt-1 break-all font-mono text-[11px] text-white/50">
                  {item.appliedHash || "No applied hash reported"}
                </div>
              </div>
            ))
          ) : (
            <div className="text-sm text-white/60">No desired config rows found yet.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
