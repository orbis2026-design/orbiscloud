import crypto from "crypto";
import { z } from "zod";
import { getControlPlaneContract } from "@/lib/control-plane-contract";

const linkedResponseSchema = z.object({
  ok: z.boolean().optional(),
  discord_id: z.union([z.string(), z.number()]),
  accounts: z
    .array(
      z.object({
        uuid: z.string().min(1),
        ign: z.string().min(1),
        survival_access: z.boolean().optional(),
      }),
    )
    .default([]),
});

export type LinkedAccount = {
  uuid: string;
  ign: string;
  discordId: string;
  survivalAccess: boolean;
};

const storefrontAccessResponseSchema = z.object({
  ok: z.boolean().optional(),
  discord_id: z.union([z.string(), z.number()]),
  is_admin: z.boolean().default(false),
  is_owner: z.boolean().default(false),
});

export type StorefrontAccess = {
  discordId: string;
  isAdmin: boolean;
  isOwner: boolean;
};

function mustEnv(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`Missing env ${key}`);
  return value;
}

function baseUrl(): string {
  const raw = mustEnv("ORBIS_CLOUD_BASE_URL");
  return raw.endsWith("/") ? raw.slice(0, -1) : raw;
}

function keyId(): string {
  return process.env.ORBIS_STOREFRONT_KEY_ID?.trim() || "storefront";
}

function secret(): string {
  return mustEnv("ORBIS_STOREFRONT_SECRET");
}

function resolveCloudAuthorization(discordBearerToken?: string): string {
  const userToken = discordBearerToken?.trim();
  if (userToken) return `Bearer ${userToken}`;

  const serviceToken = process.env.ORBIS_CLOUD_SERVICE_TOKEN?.trim();
  if (serviceToken) return `Bearer ${serviceToken}`;

  throw new Error(
    "Missing Cloud authorization: set ORBIS_CLOUD_SERVICE_TOKEN for service mode or provide a Discord token.",
  );
}

function sha256Hex(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function hmacHex(secretValue: string, msg: string): string {
  return crypto.createHmac("sha256", secretValue).update(msg).digest("hex");
}

export function buildOrbisV2Signature(args: {
  ts: number;
  nonce: string;
  method: string;
  pathAndQuery: string;
  bodyBytes: Buffer;
  secretValue: string;
}): string {
  const canon = `${args.ts}.${args.nonce}.${args.method.toUpperCase()}.${args.pathAndQuery}.${sha256Hex(args.bodyBytes)}`;
  return hmacHex(args.secretValue, canon);
}

export async function orbisSignedFetch(
  pathAndQuery: string,
  init: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    bearerDiscordToken?: string;
    timeoutMs?: number;
    traceId?: string;
  },
): Promise<unknown> {
  getControlPlaneContract();
  const method = (init.method ?? "GET").toUpperCase() as
    | "GET"
    | "POST"
    | "PUT"
    | "PATCH"
    | "DELETE";
  const bodyBytes =
    init.body === undefined ? Buffer.from("") : Buffer.from(JSON.stringify(init.body));
  const ts = Math.floor(Date.now() / 1000);
  const nonce = crypto.randomUUID();

  const sig = buildOrbisV2Signature({
    ts,
    nonce,
    method,
    pathAndQuery,
    bodyBytes,
    secretValue: secret(),
  });

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: resolveCloudAuthorization(init.bearerDiscordToken),
    "X-Orbis-Ts": String(ts),
    "X-Orbis-Nonce": nonce,
    "X-Orbis-Sig": sig,
    "X-Orbis-KeyId": keyId(),
  };

  if (init.traceId?.trim()) headers["X-Orbis-Trace-Id"] = init.traceId.trim();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), init.timeoutMs ?? 6000);

  try {
    const response = await fetch(`${baseUrl()}${pathAndQuery}`, {
      method,
      headers,
      body: method === "GET" ? undefined : bodyBytes,
      cache: "no-store",
      signal: controller.signal,
    });

    const text = await response.text().catch(() => "");
    if (!response.ok) {
      throw new Error(
        `Orbis Cloud ${pathAndQuery} failed: ${response.status}${text ? ` - ${text}` : ""}`,
      );
    }

    return text ? JSON.parse(text) : null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchLinkedAccounts(input: {
  discordAccessToken: string;
  expectedDiscordId?: string;
}): Promise<LinkedAccount[]> {
  const data = await orbisSignedFetch("/storefront/linked", {
    method: "GET",
    bearerDiscordToken: input.discordAccessToken,
    timeoutMs: 6000,
  });

  const parsed = linkedResponseSchema.parse(data);
  const discordId = String(parsed.discord_id);

  if (input.expectedDiscordId && discordId !== input.expectedDiscordId) {
    throw new Error("Discord identity mismatch from Orbis Cloud");
  }

  return parsed.accounts.map((account) => ({
    uuid: account.uuid,
    ign: account.ign,
    discordId,
    survivalAccess: Boolean(account.survival_access),
  }));
}

export async function fetchStorefrontAccess(input: {
  discordAccessToken: string;
}): Promise<StorefrontAccess> {
  const data = await orbisSignedFetch("/storefront/access", {
    method: "GET",
    bearerDiscordToken: input.discordAccessToken,
    timeoutMs: 6000,
  });

  const parsed = storefrontAccessResponseSchema.parse(data);
  return {
    discordId: String(parsed.discord_id),
    isAdmin: Boolean(parsed.is_admin),
    isOwner: Boolean(parsed.is_owner),
  };
}

const configStateResponseSchema = z.object({
  ok: z.boolean(),
  items: z.array(
    z.object({
      agentType: z.string(),
      server: z.string(),
      desiredVersion: z.number(),
      desiredUpdatedAt: z.number(),
      nodeId: z.string().nullable().optional(),
      appliedVersion: z.number(),
      appliedHash: z.string().nullable().optional(),
      reportedAt: z.number(),
      stale: z.boolean(),
    }),
  ),
});

export type ConfigStateItem = z.infer<typeof configStateResponseSchema>["items"][number];

export async function fetchConfigState(input?: {
  discordAccessToken?: string;
}): Promise<ConfigStateItem[]> {
  const data = await orbisSignedFetch("/config/state", {
    method: "GET",
    bearerDiscordToken: input?.discordAccessToken,
    timeoutMs: 7000,
  });
  return configStateResponseSchema.parse(data).items;
}
