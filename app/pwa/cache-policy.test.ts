import { describe, expect, it } from "vitest";

import { cacheNames, chooseCacheStrategy } from "./cache-policy";

const ORIGIN = "https://budget.example.com";

function strategy(path: string, options: { method?: string; mode?: string } = {}) {
  return chooseCacheStrategy({
    url: path.startsWith("http") ? path : `${ORIGIN}${path}`,
    method: options.method ?? "GET",
    mode: options.mode ?? "cors",
    origin: ORIGIN,
  });
}

describe("chooseCacheStrategy", () => {
  it("never caches pages, route data, or API responses, which can hold user data", () => {
    expect(strategy("/", { mode: "navigate" })).toBe("navigation");
    expect(strategy("/bank", { mode: "navigate" })).toBe("navigation");
    expect(strategy("/bank.data")).toBe("network-only");
    expect(strategy("/_root.data")).toBe("network-only");
    expect(strategy("/api/plaid/link-token")).toBe("network-only");
    expect(strategy("/__manifest?p=/bank")).toBe("network-only");
  });

  it("leaves requests that change data to the browser", () => {
    expect(strategy("/bank", { method: "POST", mode: "navigate" })).toBe("network-only");
    expect(strategy("/assets/app.js", { method: "POST" })).toBe("network-only");
  });

  it("serves hashed build files from the cache first", () => {
    expect(strategy("/assets/root-AbC123.js")).toBe("cache-first");
    expect(strategy("/assets/app-Xyz.css")).toBe("cache-first");
  });

  it("refreshes public files in the background", () => {
    expect(strategy("/manifest.webmanifest")).toBe("stale-while-revalidate");
    expect(strategy("/icons/icon-192.png")).toBe("stale-while-revalidate");
    expect(strategy("/offline.html")).toBe("stale-while-revalidate");
  });

  it("always gets the newest service worker from the network", () => {
    expect(strategy("/sw.js")).toBe("network-only");
  });

  it("caches Google Fonts but not other sites, such as Plaid", () => {
    expect(strategy("https://fonts.googleapis.com/css2?family=Inter")).toBe(
      "stale-while-revalidate",
    );
    expect(strategy("https://fonts.gstatic.com/s/inter/v1.woff2")).toBe(
      "stale-while-revalidate",
    );
    expect(strategy("https://cdn.plaid.com/link/v2/stable/link-initialize.js")).toBe(
      "network-only",
    );
  });
});

describe("cacheNames", () => {
  it("puts the build version in both cache names", () => {
    expect(cacheNames("abc")).toEqual({
      precache: "team-budget-precache-abc",
      runtime: "team-budget-runtime-abc",
    });
  });
});
