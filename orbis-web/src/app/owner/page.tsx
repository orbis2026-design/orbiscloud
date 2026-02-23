import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { emergencyControlAction, runOwnerCommandAction } from "@/app/owner/actions";

const commandModules = [
  {
    title: "Services",
    description: "Start, restart, and disable service units for selected targets.",
    controls: [
      { label: "Start services", command: "services.start" },
      { label: "Restart services", command: "services.restart" },
      { label: "Disable services", command: "services.disable" },
    ],
  },
  {
    title: "Secrets & Keys",
    description: "Issue, rotate, and revoke sensitive credentials.",
    controls: [
      { label: "Sync key material", command: "secrets.sync_keys" },
      { label: "Rotate secrets", command: "secrets.rotate" },
    ],
  },
  {
    title: "Node Config Sync",
    description: "Push canonical runtime configuration to target nodes.",
    controls: [
      { label: "Run config sync", command: "nodes.config_sync" },
    ],
  },
  {
    title: "Live Logs & Diagnostics",
    description: "Tail live logs and run diagnostics snapshots.",
    controls: [
      { label: "Tail live logs", command: "diagnostics.live_logs" },
      { label: "Run diagnostics", command: "diagnostics.snapshot" },
    ],
  },
  {
    title: "Access Sessions",
    description: "Review active owner sessions and apply emergency lockout.",
    controls: [
      { label: "List owner sessions", command: "sessions.list" },
      { label: "Emergency lockout", command: "sessions.emergency_lockout" },
    ],
  },
];

const emergencyControls = [
  { label: "Revoke control tokens", control: "revoke_control_tokens" },
  { label: "Force key rollover", control: "force_key_rollover" },
  { label: "Set global maintenance", control: "set_global_maintenance" },
];

export default async function OwnerCommandCenter({
  searchParams,
}: {
  searchParams?: Promise<{ target?: string }>;
}) {
  const params = await searchParams;
  const target = params?.target === "DEV_LOCAL" ? "DEV_LOCAL" : "PROD_KINETIC";

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Owner Command Center</div>
        <div className="mt-1 text-sm text-white/60">Infrastructure actions have been removed from generic Admin settings and grouped under hardened owner controls.</div>
      </div>

      <Card>
        <CardContent className="space-y-3">
          <div className="text-sm font-semibold text-white/85">Target selector (dev vs prod)</div>
          <form action="/owner" className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <div className="text-xs text-white/60">Execution target</div>
              <select name="target" defaultValue={target} className="h-10 min-w-56 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white">
                <option value="DEV_LOCAL">DEV_LOCAL — local-machine development nodes</option>
                <option value="PROD_KINETIC">PROD_KINETIC — production Kinetic nodes</option>
              </select>
            </div>
            <Button type="submit" variant="subtle">Apply target</Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {commandModules.map((m) => (
          <Card key={m.title}>
            <CardContent className="space-y-3">
              <div className="text-sm font-semibold text-white/85">{m.title}</div>
              <div className="text-xs text-white/60">{m.description}</div>
              <div className="flex flex-wrap gap-2">
                {m.controls.map((c) => (
                  <form key={c.command} action={runOwnerCommandAction}>
                    <input type="hidden" name="command" value={c.command} />
                    <input type="hidden" name="target" value={target} />
                    <Button type="submit" variant="subtle">{c.label}</Button>
                  </form>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="space-y-3">
          <div className="text-sm font-semibold text-rose-200">One-click emergency controls</div>
          <div className="text-xs text-white/60">Immediate owner controls for incident response and production safety.</div>
          <div className="flex flex-wrap gap-2">
            {emergencyControls.map((e) => (
              <form key={e.control} action={emergencyControlAction}>
                <input type="hidden" name="control" value={e.control} />
                <input type="hidden" name="target" value={target} />
                <Button type="submit" className="border-rose-300/20 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30">{e.label}</Button>
              </form>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
