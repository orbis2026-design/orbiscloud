import { describe, expect, it } from "vitest";
import { getServerEnv } from "@/lib/env";

describe("env validation", () => {
  it("throws with missing required values", () => {
    const old = process.env;
    process.env = {} as any;

    expect(() => getServerEnv()).toThrow();

    process.env = old;
  });
});
