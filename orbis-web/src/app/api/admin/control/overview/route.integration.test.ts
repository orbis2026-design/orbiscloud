import { beforeEach, describe, expect, it, vi } from "vitest";

const requireRoleMock = vi.fn(async () => {});
const getOperationalOverviewMock = vi.fn(async () => ({
  generatedAt: "2025-01-01T00:00:00.000Z",
  cloud: { ts: 1735689600, servers: [{ server: "node-1", state: "ok", age_seconds: 1 }] },
  heartbeats: { staleCount: 0 },
  queue: {
    enqueued: 1,
    success: 2,
    failure: 0,
    failureRate: 0,
    maxDepthLastHour: 1,
    maxAgeSecondsLastHour: 2,
  },
  tebex: { accepted: 3, rejected: 0, rejectReasons: {} },
  alerts: [],
  trend: [],
}));

vi.mock("@/lib/session", () => ({ requireRole: requireRoleMock }));
vi.mock("@/lib/control-dashboard", () => ({
  generateTraceId: vi.fn(() => "overview_trace_test"),
  getOperationalOverview: getOperationalOverviewMock,
}));

describe("GET /api/admin/control/overview (service credential mode)", () => {
  beforeEach(() => {
    requireRoleMock.mockClear();
    getOperationalOverviewMock.mockClear();
  });

  it("returns overview payload without requiring a Discord access token", async () => {
    const { GET } = await import("./route");
    const response = await GET();

    expect(response.status).toBe(200);
    expect(requireRoleMock).toHaveBeenCalledWith(["ADMIN"]);
    expect(getOperationalOverviewMock).toHaveBeenCalledWith({ traceId: "overview_trace_test" });

    await expect(response.json()).resolves.toMatchObject({
      traceId: "overview_trace_test",
      cloud: { servers: [{ server: "node-1" }] },
    });
  });
});
