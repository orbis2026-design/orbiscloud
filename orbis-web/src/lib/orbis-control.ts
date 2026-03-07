import crypto from "crypto";
import { assertDirectScopeConfigured, getControlPlaneContract } from "@/lib/control-plane-contract";
import { resolveControlSigningKey } from "@/lib/control-secrets";

// ─── Response types ──────────────────────────────────────────────────────────

export interface SystemdStatusResponse {
  service: string;
  ActiveState: string;
  SubState: string;
  UnitFileState: string;
}

export interface ProcessStatusResponse {
  pid?: number;
  uptime?: number;
  restarts?: number;
}

export interface KineticResponse {
  ok: boolean;
  message?: string;
  adapter?: string;
}

export interface ControlAgentResponse {
  ok: boolean;
  adapter?: string;
  status?: SystemdStatusResponse;
  process?: ProcessStatusResponse;
  kinetic?: KineticResponse;
  [key: string]: unknown;
}

// ─── Error class ─────────────────────────────────────────────────────────────

export class OrbisControlError extends Error {
  readonly host: string;
  readonly service: string;
  readonly action: string;
  readonly status: number | undefined;
  readonly agentResponse: string | undefined;

  constructor(opts: {
    message: string;
    host: string;
    service: string;
    action: string;
    status?: number;
    agentResponse?: string;
  }) {
    super(opts.message);
    this.name = "OrbisControlError";
    this.host = opts.host;
    this.service = opts.service;
    this.action = opts.action;
    this.status = opts.status;
    this.agentResponse = opts.agentResponse;
  }
}

const SERVICE_ALLOWLIST: Record<string, readonly string[]> = {
  hetzner: ["orbis-cloud.service", "orbis-web"],
  kinetic: ["orbis-cloud.service", "orbis-web"],
};

const ACTIONS = new Set(["status", "restart", "stop", "disable"]);
const DESTRUCTIVE_ACTIONS = new Set(["restart", "stop", "disable"]);

/** Returns configured host→service pairs for control operations. */
export function getControllableHostServices(): Array<{ host: string; services: string[] }> {
  let agents: Record<string, string> = {};
  try {
    const raw = process.env.ORBIS_CONTROL_AGENT_URLS_JSON?.trim();
    if (raw) agents = JSON.parse(raw) as Record<string, string>;
  } catch {
    // not configured — return empty
  }
  return Object.keys(agents).map((host) => ({
    host,
    services: [...(SERVICE_ALLOWLIST[host] ?? [])],
  }));
}

function mustEnv(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`Missing env ${key}`);
  return value;
}

function hostMap(): Record<string, string> {
  const raw = mustEnv("ORBIS_CONTROL_AGENT_URLS_JSON");
  const parsed = JSON.parse(raw) as Record<string, string>;
  return Object.fromEntries(
    Object.entries(parsed).map(([host, url]) => [host.trim(), String(url).replace(/\/$/, "")]),
  );
}

function sha256Hex(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function hmacHex(secretValue: string, msg: string): string {
  return crypto.createHmac("sha256", secretValue).update(msg).digest("hex");
}

function buildSigV2(args: {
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


function logControlAction(event: {
  host: string;
  service: string;
  action: string;
  keyId: string;
  ok: boolean;
  status?: number;
  error?: string;
}) {
  console.info("[orbis-control-audit]", JSON.stringify(event));
}

export function assertControllable(host: string, service: string, action: string) {
  if (!ACTIONS.has(action)) throw new Error("Unsupported action");
  const allowed = SERVICE_ALLOWLIST[host];
  if (!allowed || !allowed.includes(service)) {
    throw new Error("Service is not allowlisted for this host");
  }
}

export function assertDestructiveControls(input: {
  host?: string;
  service?: string;
  action: string;
  stepUpToken?: string | null;
  stepUpAt?: string | null;
  confirmationToken?: string | null;
  breakGlassToken?: string | null;
  breakGlassExpiresAt?: string | null;
}) {
  if (!DESTRUCTIVE_ACTIONS.has(input.action)) return;

  const requiredStepUp = mustEnv("ORBIS_CONTROL_STEP_UP_TOKEN");
  const requiredConfirm = mustEnv("ORBIS_CONTROL_CONFIRM_TOKEN");
  const maxAge = Number(process.env.ORBIS_CONTROL_STEP_UP_MAX_AGE_SECONDS ?? "300");

  if ((input.stepUpToken ?? "") !== requiredStepUp) {
    throw new Error("Step-up auth required for destructive control action");
  }
  if ((input.confirmationToken ?? "") !== requiredConfirm) {
    throw new Error("Confirmation token required for destructive control action");
  }
  const issuedAt = Number(input.stepUpAt ?? "0");
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(issuedAt) || issuedAt <= 0 || now - issuedAt > maxAge) {
    throw new Error("Step-up session expired");
  }

  const requiredBreakGlassToken = mustEnv("ORBIS_CONTROL_BREAK_GLASS_TOKEN");
  const breakGlassTTL = Number(process.env.ORBIS_CONTROL_BREAK_GLASS_TTL_SECONDS ?? "120");
  const breakGlassExpiresAt = Number(input.breakGlassExpiresAt ?? "0");

  if ((input.breakGlassToken ?? "") !== requiredBreakGlassToken) {
    throw new Error("Break-glass token required for destructive control action");
  }
  if (
    !Number.isFinite(breakGlassExpiresAt) ||
    breakGlassExpiresAt <= now ||
    breakGlassExpiresAt - now > breakGlassTTL
  ) {
    throw new Error("Break-glass token expired or outside TTL window");
  }
}

export function buildControlAuditMetadata(input: {
  host: string;
  service: string;
  action: string;
  ok: boolean;
  error?: string;
}) {
  const signingKey = resolveControlSigningKey();
  return {
    host: input.host,
    service: input.service,
    action: input.action,
    ok: input.ok,
    error: input.error,
    controlKeyId: signingKey.keyId,
    controlAcceptedKeyIds: signingKey.allKeyIds,
  };
}

const MAX_RETRIES = 2;
const BASE_BACKOFF_MS = 250;

function controlTimeoutMs(): number {
  return Number(process.env.ORBIS_CONTROL_TIMEOUT_MS ?? "15000");
}

function isTransient(status: number): boolean {
  return status >= 500 || status === 429;
}

async function attemptControlFetch(
  url: string,
  method: string,
  bodyBytes: Buffer,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method,
      headers,
      body: method === "GET" ? undefined : (bodyBytes as unknown as BodyInit),
      cache: "no-store",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function callControlAgent(input: {
  host: string;
  service: string;
  action: "status" | "restart" | "stop" | "disable";
}): Promise<ControlAgentResponse> {
  assertControllable(input.host, input.service, input.action);

  const agents = hostMap();
  getControlPlaneContract();
  const baseUrl = agents[input.host];
  if (!baseUrl)
    throw new OrbisControlError({
      message: `Unknown host '${input.host}'`,
      host: input.host,
      service: input.service,
      action: input.action,
    });

  assertDirectScopeConfigured(input.host, input.service);

  const pathAndQuery = `/control/service/${encodeURIComponent(input.service)}/${input.action}`;
  const method = input.action === "status" ? "GET" : "POST";
  const bodyBytes = Buffer.from("");
  const timeoutMs = controlTimeoutMs();
  const signingKey = resolveControlSigningKey();

  let lastError: unknown;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, BASE_BACKOFF_MS * 2 ** (attempt - 1)));
    }

    const ts = Math.floor(Date.now() / 1000);
    const nonce = crypto.randomUUID();

    const sig = buildSigV2({
      ts,
      nonce,
      method,
      pathAndQuery,
      bodyBytes,
      secretValue: signingKey.secret,
    });

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Orbis-Ts": String(ts),
      "X-Orbis-Nonce": nonce,
      "X-Orbis-Sig": sig,
      "X-Orbis-KeyId": signingKey.keyId,
    };

    let response: Response;
    try {
      response = await attemptControlFetch(
        `${baseUrl}${pathAndQuery}`,
        method,
        bodyBytes,
        headers,
        timeoutMs,
      );
    } catch (err) {
      // Network/timeout errors are transient — retry
      lastError = err;
      continue;
    }

    const text = await response.text().catch(() => "");

    if (!response.ok) {
      if (isTransient(response.status) && attempt < MAX_RETRIES) {
        lastError = new OrbisControlError({
          message: `Control agent error: ${response.status}${text ? ` - ${text}` : ""}`,
          host: input.host,
          service: input.service,
          action: input.action,
          status: response.status,
          agentResponse: text || undefined,
        });
        continue;
      }

      const err = new OrbisControlError({
        message: `Control agent error: ${response.status}${text ? ` - ${text}` : ""}`,
        host: input.host,
        service: input.service,
        action: input.action,
        status: response.status,
        agentResponse: text || undefined,
      });
      logControlAction({
        host: input.host,
        service: input.service,
        action: input.action,
        keyId: signingKey.keyId,
        ok: false,
        status: response.status,
        error: text || "control agent error",
      });
      throw err;
    }

    logControlAction({
      host: input.host,
      service: input.service,
      action: input.action,
      keyId: signingKey.keyId,
      ok: true,
      status: response.status,
    });
    return (text ? JSON.parse(text) : {}) as ControlAgentResponse;
  }

  // All retries exhausted
  logControlAction({
    host: input.host,
    service: input.service,
    action: input.action,
    keyId: signingKey.keyId,
    ok: false,
    error: lastError instanceof Error ? lastError.message : "network error after retries",
  });

  if (lastError instanceof OrbisControlError) throw lastError;
  throw new OrbisControlError({
    message: lastError instanceof Error ? lastError.message : "Control agent unreachable",
    host: input.host,
    service: input.service,
    action: input.action,
  });
}
