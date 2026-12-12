import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

import { serviceWorkerPlugin } from "./build-tools/service-worker-plugin.ts";

export default defineConfig(({ mode }) => {
  // Vite only exposes VITE_* variables to app code. Server code reads secrets
  // such as PLAID_SECRET from process.env, so copy the .env values there for
  // `npm run dev`. Variables already set in the shell win.
  for (const [key, value] of Object.entries(loadEnv(mode, process.cwd(), ""))) {
    process.env[key] ??= value;
  }

  return {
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
  };
});
