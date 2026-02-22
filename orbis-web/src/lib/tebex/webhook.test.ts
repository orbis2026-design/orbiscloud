import { describe, expect, it } from "vitest";
import { computeTebexSignature, verifyTebexSignature } from "@/lib/tebex/webhook";

describe("Tebex webhook signature", () => {
  it("computes a stable signature and verifies it", () => {
    const body = JSON.stringify({ hello: "world", n: 123 });
    const secret = "supersecretkey";

    const sig = computeTebexSignature(body, secret);
    expect(typeof sig).toBe("string");
    expect(sig.length).toBeGreaterThan(10);

    expect(verifyTebexSignature(body, secret, sig)).toBe(true);
    expect(verifyTebexSignature(body, secret, sig + "0")).toBe(false);
    expect(verifyTebexSignature(body, secret, null)).toBe(false);
  });
});
