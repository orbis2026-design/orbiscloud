import crypto from "crypto";
import { prisma } from "@/lib/db";
import { orbisSignedFetch } from "@/lib/orbis-cloud";

const HEARTBEAT_STALE_SECONDS = Number(process.env.OPS_HEARTBEAT_STALE_SECONDS ?? 120);
const FAILURE_SPIKE_THRESHOLD = Number(process.env.OPS_FAILURE_SPIKE_THRESHOLD ?? 0.2);
const SIGNATURE_FAILURE_THRESHOLD = Number(process.env.OPS_SIGNATURE_FAILURE_THRESHOLD ?? 3);
const NONCE_SKEW_THRESHOLD = Number(process.env.OPS_NONCE_SKEW_THRESHOLD ?? 2);

export type AlertLevel = "info" | "warning" | "critical";

export function generateTraceId(prefix = "ops"): string {
  const rand = crypto.randomBytes(5).toString("hex");
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export async function fetchCloudStatusSummary(traceId?: string) {
  const data = await orbisSignedFetch("/status/summary", {
    method: "GET",
    traceId,
  });
  const servers = Array.isArray((data as any)?.servers) ? (data as any).servers : [];
  return {
    ts: Number((data as any)?.ts ?? Math.floor(Date.now() / 1000)),
    servers,
  };
}

export async function getOperationalOverview(input: { traceId?: string }) {
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const since1h = new Date(Date.now() - 60 * 60 * 1000);

  const [cloud, queueStats, tebexEvents, recentSnapshots] = await Promise.all([
    fetchCloudStatusSummary(input.traceId),
    prisma.siteEvent.groupBy({
      by: ["type"],
      where: {
        type: { in: ["queue.action.success", "queue.action.failure", "queue.action.enqueued"] },
        createdAt: { gte: since24h },
      },
      _count: { _all: true },
    }),
    prisma.siteEvent.findMany({
      where: { type: { startsWith: "tebex.webhook." }, createdAt: { gte: since24h } },
      select: { type: true, metadata: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    prisma.siteEvent.findMany({
      where: { type: "ops.summary.snapshot", createdAt: { gte: since24h } },
      select: { createdAt: true, metadata: true },
      orderBy: { createdAt: "asc" },
      take: 72,
    }),
  ]);

  const staleHeartbeatCount = cloud.servers.filter(
    (s: any) => typeof s.age_seconds === "number" && s.age_seconds > HEARTBEAT_STALE_SECONDS,
  ).length;

  const queueCountByType = Object.fromEntries(queueStats.map((row) => [row.type, row._count._all]));
  const success = (cloud as any)?.queue?.done ?? queueCountByType["queue.action.success"] ?? 0;
  const failure = (cloud as any)?.queue?.failed ?? queueCountByType["queue.action.failure"] ?? 0;
  const enqueued = (cloud as any)?.queue?.depth ?? queueCountByType["queue.action.enqueued"] ?? 0;

  const tebexAccepted = Number(
    (cloud as any)?.tebex?.counts?.processed ??
      tebexEvents.filter((e) => e.type === "tebex.webhook.accepted").length,
  );
  const tebexRejected = Number(
    (cloud as any)?.tebex?.counts?.rejected ??
      tebexEvents.filter((e) => e.type === "tebex.webhook.rejected").length,
  );

  const rejectReasons: Record<string, number> = {
    ...(((cloud as any)?.tebex?.reject_reasons ?? {}) as Record<string, number>),
  };
  if (Object.keys(rejectReasons).length === 0) {
    for (const evt of tebexEvents) {
      if (evt.type !== "tebex.webhook.rejected") continue;
      const reason = String((evt.metadata as any)?.reason ?? "unknown");
      rejectReasons[reason] = (rejectReasons[reason] ?? 0) + 1;
    }
  }

  const totalAttempts = success + failure;
  const failureRate = totalAttempts > 0 ? failure / totalAttempts : 0;

  const queueDepthSamples = await prisma.siteEvent.findMany({
    where: { type: "queue.depth", createdAt: { gte: since1h } },
    select: { metadata: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 120,
  });

  const maxQueueDepth = Math.max(
    0,
    ...queueDepthSamples.map((s) => Number((s.metadata as any)?.depth ?? 0)),
  );
  const maxQueueAgeSeconds = Math.max(
    0,
    ...queueDepthSamples.map((s) => Number((s.metadata as any)?.oldestAgeSeconds ?? 0)),
  );

  const alerts: Array<{ key: string; level: AlertLevel; message: string }> = [];
  if (staleHeartbeatCount > 0) {
    alerts.push({
      key: "stale-heartbeat",
      level: "critical",
      message: `${staleHeartbeatCount} stale heartbeat event(s).`,
    });
  }
  if (failureRate >= FAILURE_SPIKE_THRESHOLD) {
    alerts.push({
      key: "failure-spike",
      level: "warning",
      message: `Queue failure rate ${(failureRate * 100).toFixed(1)}% exceeds threshold.`,
    });
  }

  const signatureFailures = rejectReasons["signature_invalid"] ?? 0;
  if (signatureFailures >= SIGNATURE_FAILURE_THRESHOLD) {
    alerts.push({
      key: "signature-failures",
      level: "warning",
      message: `${signatureFailures} signature failures in last 24h.`,
    });
  }

  const nonceSkew = rejectReasons["nonce_skew"] ?? 0;
  if (nonceSkew >= NONCE_SKEW_THRESHOLD) {
    alerts.push({
      key: "nonce-skew",
      level: "warning",
      message: `${nonceSkew} nonce skew rejects in last 24h.`,
    });
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    cloud,
    heartbeats: { staleCount: staleHeartbeatCount },
    queue: {
      enqueued,
      success,
      failure,
      failureRate,
      maxDepthLastHour: maxQueueDepth,
      maxAgeSecondsLastHour: maxQueueAgeSeconds,
    },
    tebex: {
      accepted: tebexAccepted,
      rejected: tebexRejected,
      rejectReasons,
    },
    alerts,
    trend: recentSnapshots.map((s) => ({ ts: s.createdAt.toISOString(), metadata: s.metadata })),
  };

  await prisma.siteEvent.create({
    data: {
      type: "ops.summary.snapshot",
      metadata: summary,
    },
  });

  return summary;
}

export async function getNodeSummary(input: { nodeId: string; traceId?: string }) {
  const cloud = await fetchCloudStatusSummary(input.traceId);
  const node = cloud.servers.find((s: any) => String(s.server) === input.nodeId);
  if (!node) return null;

  const heartbeat = await prisma.siteEvent.findFirst({
    where: { type: "agent.heartbeat", metadata: { path: ["server"], equals: input.nodeId } },
    orderBy: { createdAt: "desc" },
  });

  return { node, heartbeat };
}

export async function getActionSummary(actionId: string) {
  const byAction = await prisma.siteEvent.findMany({
    where: { metadata: { path: ["actionId"], equals: actionId } },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  return byAction;
}
