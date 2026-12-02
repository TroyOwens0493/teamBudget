import { createHash } from "node:crypto";
import path from "node:path";

import { build, type Plugin } from "vite";

export interface ServiceWorkerPluginOptions {
  /** The service worker source file. */
  entry: string;
  /** Files from public/ to cache at install time, as URL paths. */
  publicFiles: string[];
}

/**
 * Builds the service worker to /sw.js after the client build.
 *
 * The service worker needs the list of hashed files in build/client/assets,
 * which only exists after the client build. This plugin collects that list,
 * then runs a small second build of the service worker with the list inserted.
 */
export function serviceWorkerPlugin({
  entry,
  publicFiles,
}: ServiceWorkerPluginOptions): Plugin {
  let assetUrls: string[] = [];

  return {
    name: "team-budget:service-worker",
    apply: "build",
    applyToEnvironment(environment) {
      return environment.config.consumer === "client";
    },
    generateBundle(_options, bundle) {
      assetUrls = Object.keys(bundle)
        .filter((fileName) => fileName.startsWith("assets/") && !fileName.endsWith(".map"))
        .map((fileName) => `/${fileName}`)
        .sort();
    },
    async writeBundle(options) {
      const outDir = options.dir;
      if (!outDir) {
        throw new Error("The service worker plugin needs an output directory.");
      }

      const precacheUrls = [...publicFiles, ...assetUrls];
      const version = createHash("sha256")
        .update(precacheUrls.join("\n"))
        .digest("hex")
        .slice(0, 12);

      await build({
        configFile: false,
        logLevel: "warn",
        publicDir: false,
        define: {
          __PRECACHE_URLS__: JSON.stringify(precacheUrls),
          __CACHE_VERSION__: JSON.stringify(version),
        },
        build: {
          outDir,
          emptyOutDir: false,
          copyPublicDir: false,
          sourcemap: false,
          lib: {
            entry: path.resolve(entry),
            formats: ["iife"],
            name: "TeamBudgetServiceWorker",
            fileName: () => "sw.js",
          },
        },
      });
    },
  };
}
