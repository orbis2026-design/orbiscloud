import { describe, expect, it } from "vitest";
import { buildOrbisV2Signature } from "./orbis-cloud";

describe("Orbis Signature v2", () => {
  it("builds deterministic signatures for canonical request input", () => {
    const sigA = buildOrbisV2Signature({
      ts: 1700000000,
      nonce: "nonce-123",
      method: "get",
      pathAndQuery: "/storefront/linked?x=1",
      bodyBytes: Buffer.from(""),
      secretValue: "supersecret",
    });

    const sigB = buildOrbisV2Signature({
      ts: 1700000000,
      nonce: "nonce-123",
      method: "GET",
      pathAndQuery: "/storefront/linked?x=1",
      bodyBytes: Buffer.from(""),
      secretValue: "supersecret",
    });

    expect(sigA).toBe(sigB);
    expect(sigA).toHaveLength(64);
  });
});
