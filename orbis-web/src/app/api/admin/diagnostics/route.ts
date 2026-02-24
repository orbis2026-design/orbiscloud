import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { fetchStorefrontAccess } from "@/lib/orbis-cloud";
import { getControlPlaneContract } from "@/lib/control-plane-contract";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const discordId = String((session as any).discordId ?? "").trim() || null;
  const role = String((session.user as any).role ?? "USER");
  const isOwner = Boolean((session as any).isOwner ?? (session.user as any).isOwner);
  const accessToken = String((session as any).accessToken ?? "").trim();

  let cloudAccess: Record<string, unknown> = { error: "missing_discord_access_token" };
  if (accessToken) {
    try {
      const access = await fetchStorefrontAccess({ discordAccessToken: accessToken });
      cloudAccess = { discord_id: access.discordId, is_admin: access.isAdmin, is_owner: access.isOwner };
    } catch (error) {
      cloudAccess = { error: error instanceof Error ? error.message : "unknown_cloud_access_error" };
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

  return NextResponse.json({
    ok: true,
    effectiveSession: { discordId, role, isOwner },
    cloudAccess,
    controlPlane,
  });
}
