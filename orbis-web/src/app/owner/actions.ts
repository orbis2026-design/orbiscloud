"use server";

import crypto from "crypto";
import { auditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { getHostServiceStatus, postHostServiceAction } from "@/lib/host-agent";
import { requireOwnerAccess } from "@/lib/session";

type Target = "DEV_LOCAL" | "PROD_KINETIC";
type OwnerActionKind = "command" | "emergency";
type ServiceAction = "status" | "restart" | "stop" | "disable";

type OwnerActionSpec = {
  host: "hetzner" | "kinetic";
  service: "orbis-cloud.service" | "orbis-web";
  action: ServiceAction;
};

const TARGET_TO_HOST: Record<Target, OwnerActionSpec["host"]> = {
  DEV_LOCAL: "hetzner",
  PROD_KINETIC: "kinetic",
};

const COMMAND_ALLOWLIST: Record<string, Omit<OwnerActionSpec, "host">> = {
  "services.start": { service: "orbis-cloud.service", action: "restart" },
  "services.restart": { service: "orbis-cloud.service", action: "restart" },
  "services.disable": { service: "orbis-cloud.service", action: "disable" },
  "secrets.sync_keys": { service: "orbis-web", action: "status" },
  "secrets.rotate": { service: "orbis-web", action: "restart" },
  "nodes.config_sync": { service: "orbis-cloud.service", action: "restart" },
  "diagnostics.live_logs": { service: "orbis-web", action: "status" },
  "diagnostics.snapshot": { service: "orbis-cloud.service", action: "status" },
  "sessions.list": { service: "orbis-web", action: "status" },
  "sessions.emergency_lockout": { service: "orbis-web", action: "stop" },
};

const EMERGENCY_ALLOWLIST: Record<string, Omit<OwnerActionSpec, "host">> = {
  revoke_control_tokens: { service: "orbis-web", action: "disable" },
  force_key_rollover: { service: "orbis-web", action: "restart" },
  set_global_maintenance: { service: "orbis-cloud.service", action: "stop" },
};

function assertTarget(target: string): Target {
  if (target !== "DEV_LOCAL" && target !== "PROD_KINETIC") {
    throw new Error("Invalid target");
  }
  return target;
}

function resolveActionSpec(input: { kind: OwnerActionKind; key: string; target: Target }): OwnerActionSpec {
  const mapping = input.kind === "command" ? COMMAND_ALLOWLIST[input.key] : EMERGENCY_ALLOWLIST[input.key];
  if (!mapping) throw new Error("Unsupported owner action");

  return {
    host: TARGET_TO_HOST[input.target],
    service: mapping.service,
    action: mapping.action,
  };
}

async function executeOwnerAction(input: { kind: OwnerActionKind; key: string; target: Target }) {
  const session = await requireOwnerAccess({ destructive: true });
  const traceId = crypto.randomUUID();
  const spec = resolveActionSpec(input);

  let resultStatus: "ok" | "error" = "ok";
  let result: unknown = null;
  let errorMessage: string | null = null;

  try {
    result =
      spec.action === "status"
        ? await getHostServiceStatus({ host: spec.host, service: spec.service, traceId })
        : await postHostServiceAction({
            host: spec.host,
            service: spec.service,
            action: spec.action,
            traceId,
          });
  } catch (error: any) {
    resultStatus = "error";
    errorMessage = error?.message ?? "Host agent request failed";
  }

  const metadata: Prisma.InputJsonObject = {
    kind: input.kind,
    key: input.key,
    target: input.target,
    resultStatus,
    hostId: spec.host,
    serviceName: spec.service,
    serviceAction: spec.action,
    traceId,
    result: JSON.parse(JSON.stringify(result ?? null)) as Prisma.InputJsonValue,
    errorMessage,
    initiatedAt: new Date().toISOString(),
  };

  await auditLog({
    actorUserId: session.user!.id,
    actorEmail: session.user!.email ?? null,
    action: `owner.${input.kind}.${input.key}`,
    targetType: "owner_command_center",
    targetId: spec.host,
    metadata,
  });

  await prisma.siteEvent.create({
    data: {
      type: `owner.${input.kind}.${input.key}`,
      metadata,
    },
  });

  if (resultStatus === "error") {
    throw new Error(errorMessage ?? "Owner action failed");
  }
}

export async function runOwnerCommandAction(formData: FormData) {
  await executeOwnerAction({
    kind: "command",
    key: String(formData.get("command") ?? ""),
    target: assertTarget(String(formData.get("target") ?? "PROD_KINETIC")),
  });
}

export async function emergencyControlAction(formData: FormData) {
  await executeOwnerAction({
    kind: "emergency",
    key: String(formData.get("control") ?? ""),
    target: assertTarget(String(formData.get("target") ?? "PROD_KINETIC")),
  });
}
