import { describe, expect, it, vi } from "vitest";

import { loader } from "./healthz";

describe("GET /healthz", () => {
  it("reports ok and the running version", async () => {
    vi.stubEnv("APP_VERSION", "abc123");

    const response = loader();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok", version: "abc123" });
  });

  it("reports 'dev' when no version was set at build time", async () => {
    vi.stubEnv("APP_VERSION", undefined);
    expect(await loader().json()).toMatchObject({ version: "dev" });
  });
});
