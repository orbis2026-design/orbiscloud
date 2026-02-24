import crypto from "crypto";
import { buildOrbisV2Signature } from "@/lib/orbis-cloud";
import { assertDirectScopeConfigured, getControlPlaneContract } from "@/lib/control-plane-contract";

export type HostAgentServiceAction = "restart" | "stop" | "disable";

function mustEnv(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`Missing env ${key}`);
  return value;
}

function hostMap(): Record<string, string> {
  const raw = mustEnv("ORBIS_CONTROL_AGENT_URLS_JSON");
  const parsed = JSON.parse(raw) as Record<string, string>;
  return Object.fromEntries(
    Object.entries(parsed).map(([host, url]) => [host.trim(), String(url).trim().replace(/\/$/, "")]),
  );
}

function keyId(): string {
  return process.env.ORBIS_CONTROL_KEY_ID?.trim() || "control-web";
}

function secret(): string {
  return mustEnv("ORBIS_CONTROL_SECRET");
}

async function hostAgentFetch(input: {
  host: string;
  pathAndQuery: string;
  method: "GET" | "POST";
  traceId: string;
}): Promise<unknown> {
  getControlPlaneContract();
  const baseUrl = hostMap()[input.host];
  if (!baseUrl) throw new Error(`Unknown host '${input.host}'`);

  const serviceMatch = input.pathAndQuery.match(/^\/control\/service\/([^/]+)/);
  if (serviceMatch) assertDirectScopeConfigured(input.host, decodeURIComponent(serviceMatch[1]));

  const bodyBytes = Buffer.from("");
  const ts = Math.floor(Date.now() / 1000);
  const nonce = crypto.randomUUID();

  const sig = buildOrbisV2Signature({
    ts,
    nonce,
    method: input.method,
    pathAndQuery: input.pathAndQuery,
    bodyBytes,
    secretValue: secret(),
  });

  const response = await fetch(`${baseUrl}${input.pathAndQuery}`, {
    method: input.method,
    headers: {
      "Content-Type": "application/json",
      "X-Orbis-Ts": String(ts),
      "X-Orbis-Nonce": nonce,
      "X-Orbis-Sig": sig,
      "X-Orbis-KeyId": keyId(),
      "X-Orbis-Trace-Id": input.traceId,
    },
    body: input.method === "GET" ? undefined : bodyBytes,
    cache: "no-store",
  });

  const text = await response.text().catch(() => "");
  if (!response.ok) {
    throw new Error(`Host agent ${input.pathAndQuery} failed: ${response.status}${text ? ` - ${text}` : ""}`);
  }

  return text ? JSON.parse(text) : null;
}

export async function getHostServiceStatus(input: { host: string; service: string; traceId: string }) {
  return hostAgentFetch({
    host: input.host,
    method: "GET",
    pathAndQuery: `/control/service/${encodeURIComponent(input.service)}/status`,
    traceId: input.traceId,
  });
}

export async function postHostServiceAction(input: {
  host: string;
  service: string;
  action: HostAgentServiceAction;
  traceId: string;
}) {
  return hostAgentFetch({
    host: input.host,
    method: "POST",
    pathAndQuery: `/control/service/${encodeURIComponent(input.service)}/${input.action}`,
    traceId: input.traceId,
  });
}

