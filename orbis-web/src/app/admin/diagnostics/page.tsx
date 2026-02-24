import { auth } from "@/auth";
import { getControlPlaneContract } from "@/lib/control-plane-contract";
import { fetchCloudStatusSummary } from "@/lib/control-dashboard";
import { Card, CardContent } from "@/components/ui/card";

export default async function AdminDiagnosticsPage() {
  const session = await auth();

  if (!session?.user) {
    return <div className="text-sm text-white/70">Sign in required.</div>;
  }

  const discordId = String((session as any).discordId ?? "").trim() || null;
  const role = String((session.user as any).role ?? "USER");
  const isOwner = Boolean((session as any).isOwner ?? (session.user as any).isOwner);
  let cloudAccess: Record<string, unknown> = { mode: "service_credentials" };
  try {
    const status = await fetchCloudStatusSummary("diagnostics");
    cloudAccess = {
      mode: "service_credentials",
      reachable: true,
      serverCount: status.servers.length,
      ts: status.ts,
    };
  } catch (error) {
    cloudAccess = {
      mode: "service_credentials",
      error: error instanceof Error ? error.message : "unknown_cloud_access_error",
    };
  }

  let controlPlane: Record<string, unknown> = {};
  try {
    const contract = getControlPlaneContract();
    controlPlane = {
      hosts: contract.hosts,
      webToCloud: {
        keyId: process.env.ORBIS_STOREFRONT_KEY_ID?.trim() || "storefront",
        requiredScopes: contract.cloudScopes,
      },
      matrix: contract.hosts.map((host) => ({
        host,
        webToHostDirect: {
          keyId: contract.keyId,
          configuredScopes: contract.directScopesByHost[host] ?? [],
          wildcard: (contract.directScopesByHost[host] ?? []).includes("*"),
        },
        cloudToHostProxied: {
          configuredScopes: contract.proxiedScopesByHost[host] ?? [],
          configured: (contract.proxiedScopesByHost[host] ?? []).length > 0,
        },
      })),
    };
  } catch (error) {
    controlPlane = {
      error: error instanceof Error ? error.message : "control_plane_contract_error",
    };
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Admin Diagnostics</div>
        <div className="mt-1 text-sm text-white/60">
          Verify admin session and service-to-service Cloud credentials for control routes.
        </div>
      </div>

      <Card>
        <CardContent>
          <div className="text-sm font-semibold text-white/85">Effective session</div>
          <pre className="mt-3 overflow-x-auto rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-white/75">
            {JSON.stringify({ discordId, role, isOwner }, null, 2)}
          </pre>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <div className="text-sm font-semibold text-white/85">
            Cloud access (service credential mode)
          </div>
          <pre className="mt-3 overflow-x-auto rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-white/75">
            {JSON.stringify(cloudAccess, null, 2)}
          </pre>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <div className="text-sm font-semibold text-white/85">Control-plane capability matrix</div>
          <pre className="mt-3 overflow-x-auto rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-white/75">
            {JSON.stringify(controlPlane, null, 2)}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
