import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";
import { generateTraceId, getOperationalOverview } from "@/lib/control-dashboard";
import {
  callControlAgent,
  getControllableHostServices,
  type ControlAgentResponse,
} from "@/lib/orbis-control";
import {
  restartServiceAction,
  stopServiceAction,
  disableServiceAction,
} from "./actions";

type ServiceStatusResult =
  | { ok: true; data: ControlAgentResponse }
  | { ok: false; error: string };

async function fetchAllServiceStatuses(): Promise<
  Array<{ host: string; service: string; result: ServiceStatusResult }>
> {
  const pairs = getControllableHostServices();
  const settled = await Promise.allSettled(
    pairs.flatMap(({ host, services }) =>
      services.map(async (service) => {
        const result = await callControlAgent({ host, service, action: "status" })
          .then((data) => ({ ok: true as const, data }))
          .catch((err) => ({ ok: false as const, error: String(err?.message ?? err) }));
        return { host, service, result };
      }),
    ),
  );
  return settled
    .filter((s): s is PromiseFulfilledResult<{ host: string; service: string; result: ServiceStatusResult }> =>
      s.status === "fulfilled",
    )
    .map((s) => s.value);
}

function activeStateDot(state: string | undefined) {
  if (!state) return "bg-white/30";
  if (state === "active") return "bg-emerald-400";
  if (state === "failed") return "bg-red-400";
  return "bg-amber-400";
}

function alertBorder(level: string) {
  if (level === "critical") return "border-red-400/40 bg-red-500/10 text-red-200";
  if (level === "warning") return "border-amber-400/30 bg-amber-500/10 text-amber-100";
  return "border-blue-400/20 bg-blue-500/5 text-blue-200";
}

export default async function ControlOverviewPage() {
  const traceId = generateTraceId("overview");
  const [data, serviceStatuses] = await Promise.all([
    getOperationalOverview({ traceId }),
    fetchAllServiceStatuses(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Control Overview</div>
        <div className="mt-1 text-sm text-white/60">
          Command-center dashboard — live service status, queue health, and remote control actions.
        </div>
        <div className="mt-2 font-mono text-xs text-white/45">traceId: {traceId}</div>
      </div>

      {/* Operational summary */}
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

      {/* Service status grid */}
      <section className="space-y-3">
        <div className="text-lg font-semibold text-white/90">Service Status</div>
        {serviceStatuses.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-sm text-white/50">
            No controllable hosts configured.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {serviceStatuses.map(({ host, service, result }) => {
              const activeState = result.ok ? result.data.status?.ActiveState : undefined;
              const subState = result.ok ? result.data.status?.SubState : undefined;
              const unitFileState = result.ok ? result.data.status?.UnitFileState : undefined;
              const adapter = result.ok ? result.data.adapter : undefined;
              return (
                <div
                  key={`${host}/${service}`}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full ${activeStateDot(activeState)}`}
                          aria-hidden
                        />
                        <span className="font-mono text-sm font-semibold text-white/90">{service}</span>
                      </div>
                      <div className="mt-0.5 pl-4.5 font-mono text-xs text-white/50">{host}</div>
                    </div>
                    {adapter && (
                      <span className="shrink-0 rounded-lg border border-white/10 bg-black/30 px-2 py-0.5 font-mono text-xs text-white/50">
                        {adapter}
                      </span>
                    )}
                  </div>

                  {result.ok ? (
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <div>
                        <div className="font-mono text-xs text-white/40">ActiveState</div>
                        <div className="font-mono text-xs text-white/75">{activeState ?? "—"}</div>
                      </div>
                      <div>
                        <div className="font-mono text-xs text-white/40">SubState</div>
                        <div className="font-mono text-xs text-white/75">{subState ?? "—"}</div>
                      </div>
                      <div>
                        <div className="font-mono text-xs text-white/40">UnitFileState</div>
                        <div className="font-mono text-xs text-white/75">{unitFileState ?? "—"}</div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 rounded-xl border border-red-400/20 bg-red-500/5 px-3 py-2 font-mono text-xs text-red-300">
                      {result.error}
                    </div>
                  )}

                  {/* Action buttons */}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <form action={restartServiceAction}>
                      <input type="hidden" name="host" value={host} />
                      <input type="hidden" name="service" value={service} />
                      <button
                        type="submit"
                        className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200 transition hover:bg-amber-500/20"
                      >
                        Restart
                      </button>
                    </form>
                    <form action={stopServiceAction}>
                      <input type="hidden" name="host" value={host} />
                      <input type="hidden" name="service" value={service} />
                      <button
                        type="submit"
                        className="rounded-xl border border-orange-400/30 bg-orange-500/10 px-3 py-1.5 text-xs text-orange-200 transition hover:bg-orange-500/20"
                      >
                        Stop
                      </button>
                    </form>
                    <form action={disableServiceAction}>
                      <input type="hidden" name="host" value={host} />
                      <input type="hidden" name="service" value={service} />
                      <button
                        type="submit"
                        className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-200 transition hover:bg-red-500/20"
                      >
                        Disable
                      </button>
                    </form>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Alerts */}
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
                  className={`rounded-xl border px-3 py-2 text-sm ${alertBorder(a.level)}`}
                >
                  [{a.level}] {a.message}
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Cloud nodes */}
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

      {/* Tebex reject reasons */}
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
