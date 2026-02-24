import { getControlPlaneContract } from "@/lib/control-plane-contract";

export type SecretProvider = "env" | "vault" | "ssm" | "kms-env";

type KeyringPayload = {
  activeKeyId?: string;
  lastRotatedAt?: string;
  keys?: Record<string, string>;
};

function mustEnv(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`Missing env ${key}`);
  return value;
}

function parseKeyring(raw: string | undefined): KeyringPayload | null {
  const value = raw?.trim();
  if (!value) return null;
  const parsed = JSON.parse(value) as KeyringPayload;
  if (!parsed || typeof parsed !== "object") return null;
  return parsed;
}

function resolveFromKeyring(input: {
  keyringEnv: string;
  fallbackKeyIdEnv: string;
  fallbackSecretEnv: string;
  defaultKeyId: string;
}) {
  const keyring = parseKeyring(process.env[input.keyringEnv]);
  if (keyring?.keys && Object.keys(keyring.keys).length > 0) {
    const activeKeyId = (keyring.activeKeyId ?? "").trim() || Object.keys(keyring.keys)[0];
    const secret = (keyring.keys[activeKeyId] ?? "").trim();
    if (!secret) throw new Error(`Active key '${activeKeyId}' missing secret in ${input.keyringEnv}`);
    return {
      keyId: activeKeyId,
      secret,
      allKeyIds: Object.keys(keyring.keys),
      lastRotatedAt: keyring.lastRotatedAt?.trim() || null,
    };
  }

  return {
    keyId: process.env[input.fallbackKeyIdEnv]?.trim() || input.defaultKeyId,
    secret: mustEnv(input.fallbackSecretEnv),
    allKeyIds: [process.env[input.fallbackKeyIdEnv]?.trim() || input.defaultKeyId],
    lastRotatedAt: process.env[`${input.fallbackKeyIdEnv}_LAST_ROTATED_AT`]?.trim() || null,
  };
}

export function resolveControlSigningKey() {
  return resolveFromKeyring({
    keyringEnv: "ORBIS_CONTROL_KEYRING_JSON",
    fallbackKeyIdEnv: "ORBIS_CONTROL_KEY_ID",
    fallbackSecretEnv: "ORBIS_CONTROL_SECRET",
    defaultKeyId: "control-web",
  });
}

export function resolveCloudSigningKey() {
  return resolveFromKeyring({
    keyringEnv: "ORBIS_STOREFRONT_KEYRING_JSON",
    fallbackKeyIdEnv: "ORBIS_STOREFRONT_KEY_ID",
    fallbackSecretEnv: "ORBIS_STOREFRONT_SECRET",
    defaultKeyId: "storefront",
  });
}

export function getSecretSourceOfTruth() {
  const provider = (process.env.ORBIS_SECRET_PROVIDER?.trim() || "env") as SecretProvider;
  const injectedBy = process.env.ORBIS_SECRET_INJECTOR?.trim() || "runtime-env";
  return { provider, injectedBy };
}

export function getControlOperabilitySnapshot() {
  const contract = getControlPlaneContract();
  const control = resolveControlSigningKey();
  const cloud = resolveCloudSigningKey();

  const scopeCoverageByHost = Object.fromEntries(
    contract.hosts.map((host) => {
      const scopes = contract.directScopesByHost[host] ?? [];
      const required = new Set([`control:service:${host}:orbis-cloud.service`, `control:service:${host}:orbis-web`]);
      const covered = scopes.includes("*") || [...required].every((scope) => scopes.includes(scope));
      return [host, { covered, configuredScopeCount: scopes.length }];
    }),
  );

  return {
    secretSource: getSecretSourceOfTruth(),
    control: {
      activeKeyId: control.keyId,
      acceptedKeyIds: control.allKeyIds,
      lastRotatedAt: control.lastRotatedAt,
    },
    cloud: {
      activeKeyId: cloud.keyId,
      acceptedKeyIds: cloud.allKeyIds,
      lastRotatedAt: cloud.lastRotatedAt,
    },
    scopeCoverageByHost,
  };
}
