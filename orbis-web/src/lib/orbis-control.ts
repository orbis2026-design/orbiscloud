import crypto from "crypto";
import { assertDirectScopeConfigured, getControlPlaneContract } from "@/lib/control-plane-contract";
import { resolveControlSigningKey } from "@/lib/control-secrets";

const SERVICE_ALLOWLIST: Record<string, readonly string[]> = {
  hetzner: ["orbis-cloud.service", "orbis-web"],
  kinetic: ["orbis-cloud.service", "orbis-web"],
};

const ACTIONS = new Set(["status", "restart", "stop", "disable"]);
const DESTRUCTIVE_ACTIONS = new Set(["restart", "stop", "disable"]);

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

export async function callControlAgent(input: {
  host: string;
  service: string;
  action: "status" | "restart" | "stop" | "disable";
}) {
  assertControllable(input.host, input.service, input.action);

  const agents = hostMap();
  getControlPlaneContract();
  const baseUrl = agents[input.host];
  if (!baseUrl) throw new Error(`Unknown host '${input.host}'`);

  assertDirectScopeConfigured(input.host, input.service);
  const pathAndQuery = `/control/service/${encodeURIComponent(input.service)}/${input.action}`;
  const method = input.action === "status" ? "GET" : "POST";
  const bodyBytes = Buffer.from("");
  const ts = Math.floor(Date.now() / 1000);
  const nonce = crypto.randomUUID();
  const signingKey = resolveControlSigningKey();

  const sig = buildSigV2({
    ts,
    nonce,
    method,
    pathAndQuery,
    bodyBytes,
    secretValue: signingKey.secret,
  });

  const response = await fetch(`${baseUrl}${pathAndQuery}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Orbis-Ts": String(ts),
      "X-Orbis-Nonce": nonce,
      "X-Orbis-Sig": sig,
      "X-Orbis-KeyId": signingKey.keyId,
    },
    body: method === "GET" ? undefined : bodyBytes,
    cache: "no-store",
  });

  const text = await response.text().catch(() => "");
  if (!response.ok) {
    logControlAction({
      host: input.host,
      service: input.service,
      action: input.action,
      keyId: signingKey.keyId,
      ok: false,
      status: response.status,
      error: text || "control agent error",
    });
    throw new Error(`Control agent error: ${response.status}${text ? ` - ${text}` : ""}`);
  }

  logControlAction({
    host: input.host,
    service: input.service,
    action: input.action,
    keyId: signingKey.keyId,
    ok: true,
    status: response.status,
  });
  return text ? JSON.parse(text) : null;
}
