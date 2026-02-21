import crypto from "crypto";

export type LinkedAccount = {
  uuid: string;
  ign: string;
  discordId: string;
};

function mustEnv(key: string): string {
  const v = process.env[key];
  if (!v) throw new Error(`Missing env ${key}`);
  return v;
}

function sha256Hex(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function hmacHex(secret: string, msg: string): string {
  return crypto.createHmac("sha256", secret).update(msg).digest("hex");
}

function baseUrl(): string {
  const raw = mustEnv("ORBIS_CLOUD_BASE_URL");
  return raw.endsWith("/") ? raw.slice(0, -1) : raw;
}

function keyId(): string {
  return (process.env.ORBIS_STOREFRONT_KEY_ID || "storefront").trim() || "storefront";
}

function secret(): string {
  return mustEnv("ORBIS_STOREFRONT_SECRET");
}

export async function orbisSignedFetch(pathAndQuery: string, init: {
  method?: string;
  body?: unknown;
  bearerDiscordToken?: string;
  timeoutMs?: number;
} = {}) {
  const method = (init.method || "GET").toUpperCase();
  const bodyBytes = init.body === undefined ? Buffer.from("") : Buffer.from(JSON.stringify(init.body));

  const ts = Math.floor(Date.now() / 1000);
  const nonce = crypto.randomUUID();

  const canon = `${ts}.${nonce}.${method}.${pathAndQuery}.${sha256Hex(bodyBytes)}`;
  const sig = hmacHex(secret(), canon);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Orbis-Ts": String(ts),
    "X-Orbis-Nonce": nonce,
    "X-Orbis-Sig": sig,
    "X-Orbis-KeyId": keyId(),
  };

  if (init.bearerDiscordToken) {
    headers["Authorization"] = `Bearer ${init.bearerDiscordToken}`;
  }

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 5000);

  try {
    const res = await fetch(`${baseUrl()}${pathAndQuery}`, {
      method,
      headers,
      body: method === "GET" || method === "HEAD" ? undefined : bodyBytes,
      signal: ctrl.signal,
      cache: "no-store",
    });

    const text = await res.text().catch(() => "");
    if (!res.ok) {
      throw new Error(`Orbis Cloud ${pathAndQuery} failed: ${res.status}${text ? ` — ${text}` : ""}`);
    }
    return text ? JSON.parse(text) : null;
  } finally {
    clearTimeout(t);
  }
}

export async function fetchLinkedAccounts(discordAccessToken: string): Promise<LinkedAccount[]> {
  const data = await orbisSignedFetch("/storefront/linked", {
    bearerDiscordToken: discordAccessToken,
    timeoutMs: 6000,
  });
  const did = String((data as any)?.discord_id ?? "");
  const raw = Array.isArray((data as any)?.accounts) ? ((data as any).accounts as any[]) : [];

  return raw
    .filter((a) => a && typeof a.uuid === "string" && typeof a.ign === "string")
    .map((a) => ({ uuid: a.uuid, ign: a.ign, discordId: did }));
}
