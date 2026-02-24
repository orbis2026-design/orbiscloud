import { Card, CardContent } from "@/components/ui/card";
import { fetchConfigState } from "@/lib/orbis-cloud";

export default async function AdminControlConfigPage() {
  let items: Awaited<ReturnType<typeof fetchConfigState>> = [];
  let error = "";

  try {
    items = await fetchConfigState();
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
