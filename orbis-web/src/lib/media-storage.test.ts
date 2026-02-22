import { describe, expect, it } from "vitest";
import { buildMediaFileName } from "./media-storage";

describe("buildMediaFileName", () => {
  it("uses image extensions for known MIME types", () => {
    expect(buildMediaFileName("image/png")).toMatch(/\.png$/);
    expect(buildMediaFileName("image/jpeg")).toMatch(/\.jpg$/);
    expect(buildMediaFileName("image/webp")).toMatch(/\.webp$/);
    expect(buildMediaFileName("image/gif")).toMatch(/\.gif$/);
  });

  it("falls back to extensionless names for unknown MIME types", () => {
    expect(buildMediaFileName("application/octet-stream")).toMatch(/^[0-9a-f-]{36}$/);
  });
});
