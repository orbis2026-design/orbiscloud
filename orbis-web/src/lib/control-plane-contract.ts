import { z } from "zod";

type ScopeSummary = {
  hosts: string[];
  keyId: string;
  directScopesByHost: Record<string, string[]>;
  proxiedScopesByHost: Record<string, string[]>;
  cloudScopes: string[];
};

const listSchema = z.array(z.string().min(1)).min(1);

let cached: ScopeSummary | null = null;

function parseJsonMap(envKey: string): Record<string, string[]> {
  const raw = process.env[envKey]?.trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  const out: Record<string, string[]> = {};
  for (const [host, scopes] of Object.entries(parsed)) {
    if (!Array.isArray(scopes)) throw new Error(`${envKey}.${host} must be an array of scope strings`);
    out[host.trim()] = listSchema.parse(scopes.map((x) => String(x).trim()));
  }
  return out;
}

function parseHostMap(): string[] {
  const raw = process.env.ORBIS_CONTROL_AGENT_URLS_JSON?.trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  return Object.keys(parsed).map((h) => h.trim()).filter(Boolean);
}

export function getControlPlaneContract(): ScopeSummary {
  if (cached) return cached;

  const directScopesByHost = parseJsonMap("ORBIS_CONTROL_KEY_SCOPES_JSON");
  const proxiedScopesByHost = parseJsonMap("ORBIS_CLOUD_TO_HOST_REQUIRED_SCOPES_JSON");
  const hosts = Array.from(new Set([...parseHostMap(), ...Object.keys(directScopesByHost), ...Object.keys(proxiedScopesByHost)])).sort();
  const keyId = (process.env.ORBIS_CONTROL_KEY_ID ?? "").trim() || "control-web";
  const cloudKeyId = (process.env.ORBIS_STOREFRONT_KEY_ID ?? "").trim() || "storefront";

  const cloudScopes = listSchema.parse(
    String(process.env.ORBIS_CLOUD_REQUIRED_SCOPES ?? "storefront:linked:read,storefront:access:read")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  );

  for (const host of hosts) {
    if (process.env.ORBIS_CONTROL_AGENT_URLS_JSON?.trim() && (!directScopesByHost[host] || directScopesByHost[host].length === 0)) {
      throw new Error(
        `Missing direct control scopes for host '${host}'. Set ORBIS_CONTROL_KEY_SCOPES_JSON['${host}'] with required scopes.`,
      );
    }
  }

  if (!(globalThis as any).__orbisControlPlaneContractLogged) {
    (globalThis as any).__orbisControlPlaneContractLogged = true;
    console.info(
      "[orbis-control-contract] startup summary",
      JSON.stringify({
        hosts,
        keyIds: { webToHost: keyId, webToCloud: cloudKeyId },
        cloudScopeCount: cloudScopes.length,
        directScopeCountByHost: Object.fromEntries(hosts.map((h) => [h, (directScopesByHost[h] ?? []).length])),
        proxiedScopeCountByHost: Object.fromEntries(hosts.map((h) => [h, (proxiedScopesByHost[h] ?? []).length])),
      }),
    );
  }

  cached = { hosts, keyId, directScopesByHost, proxiedScopesByHost, cloudScopes };
  return cached;
}

export function requiredDirectScope(host: string, service: string): string {
  return `control:service:${host}:${service}`;
}

export function assertDirectScopeConfigured(host: string, service: string) {
  const contract = getControlPlaneContract();
  const required = requiredDirectScope(host, service);
  const configured = new Set(contract.directScopesByHost[host] ?? []);
  if (!configured.has("*") && !configured.has(required)) {
    throw new Error(
      `Control scope missing for host '${host}' service '${service}'. Required scope '${required}' is not present in ORBIS_CONTROL_KEY_SCOPES_JSON['${host}'].`,
    );
  }
}
