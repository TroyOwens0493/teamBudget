/**
 * Decides how the service worker handles each request. This file has no
 * browser-only code, so it runs in both the service worker and unit tests.
 *
 * Privacy rule: never cache a response that can contain a user's data. Pages
 * are rendered on the server with the user's budget in them, so HTML pages,
 * route data (*.data), and /api responses always go to the network.
 */

export const CACHE_PREFIX = "team-budget-";

export function cacheNames(version: string) {
  return {
    /** App files listed at build time. Safe to keep: no user data. */
    precache: `${CACHE_PREFIX}precache-${version}`,
    /**
     * Files cached while the app runs, such as fonts and icons. The version is
     * in the name so old copies are deleted when a new version activates.
     */
    runtime: `${CACHE_PREFIX}runtime-${version}`,
  };
}

export const OFFLINE_PAGE = "/offline.html";

export type CacheStrategy =
  /** Do not handle the request. The browser fetches it as usual. */
  | "network-only"
  /** Page loads: use the network, and show the offline page if it fails. */
  | "navigation"
  /** Hashed build files never change, so use the cached copy if there is one. */
  | "cache-first"
  /** Answer from the cache right away and refresh the copy in the background. */
  | "stale-while-revalidate";

export interface RequestInfoForCache {
  url: string;
  method: string;
  mode: string;
  /** The app's own origin, for example "https://budget.example.com". */
  origin: string;
}

const FONT_HOSTS = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);

const PUBLIC_FILES = new Set([
  OFFLINE_PAGE,
  "/manifest.webmanifest",
  "/favicon.ico",
]);

export function chooseCacheStrategy({
  url,
  method,
  mode,
  origin,
}: RequestInfoForCache): CacheStrategy {
  if (method !== "GET") {
    return "network-only";
  }

  const { origin: requestOrigin, hostname, pathname } = new URL(url);
  if (requestOrigin !== origin) {
    return FONT_HOSTS.has(hostname) ? "stale-while-revalidate" : "network-only";
  }

  if (mode === "navigate") {
    return "navigation";
  }
  if (
    pathname.startsWith("/api/") ||
    pathname.endsWith(".data") ||
    pathname === "/__manifest" ||
    pathname === "/sw.js"
  ) {
    return "network-only";
  }
  if (pathname.startsWith("/assets/")) {
    return "cache-first";
  }
  if (PUBLIC_FILES.has(pathname) || pathname.startsWith("/icons/")) {
    return "stale-while-revalidate";
  }
  return "network-only";
}
