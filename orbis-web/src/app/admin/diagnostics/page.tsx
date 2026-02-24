import { auth } from "@/auth";
import { fetchStorefrontAccess } from "@/lib/orbis-cloud";
import { getControlPlaneContract } from "@/lib/control-plane-contract";
import { Card, CardContent } from "@/components/ui/card";

export default async function AdminDiagnosticsPage() {
  const session = await auth();

  if (!session?.user) {
    return <div className="text-sm text-white/70">Sign in required.</div>;
  }

  const discordId = String((session as any).discordId ?? "").trim() || null;
  const role = String((session.user as any).role ?? "USER");
  const isOwner = Boolean((session as any).isOwner ?? (session.user as any).isOwner);
  const accessToken = String((session as any).accessToken ?? "").trim();

  let cloudAccess: { is_admin: boolean; is_owner: boolean; discord_id: string | null } | { error: string } = {
    error: "missing_discord_access_token",
  };

  if (accessToken) {
    try {
      const access = await fetchStorefrontAccess({ discordAccessToken: accessToken });
      cloudAccess = {
        is_admin: access.isAdmin,
        is_owner: access.isOwner,
        discord_id: access.discordId,
      };
    } catch (error) {
      cloudAccess = {
        error: error instanceof Error ? error.message : "unknown_cloud_access_error",
      };
    }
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
    controlPlane = { error: error instanceof Error ? error.message : "control_plane_contract_error" };
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Admin Diagnostics</div>
        <div className="mt-1 text-sm text-white/60">
          Verify session identity and Cloud access agreement before enabling owner operations.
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
          <div className="text-sm font-semibold text-white/85">Cloud access (/storefront/access)</div>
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
