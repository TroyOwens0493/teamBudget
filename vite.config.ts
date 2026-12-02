import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

import { serviceWorkerPlugin } from "./build-tools/service-worker-plugin.ts";

export default defineConfig({
  plugins: [
    tailwindcss(),
    reactRouter(),
    serviceWorkerPlugin({
      entry: "app/pwa/sw.ts",
      publicFiles: [
        "/offline.html",
        "/manifest.webmanifest",
        "/favicon.ico",
        "/icons/icon-192.png",
        "/icons/icon-512.png",
        "/icons/icon.svg",
      ],
    }),
  ],
  resolve: {
    tsconfigPaths: true,
  },
});
