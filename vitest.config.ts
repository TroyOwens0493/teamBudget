import { defineConfig } from "vitest/config";

// Vitest runs without the React Router Vite plugin. That plugin is for the
// app build and dev server, and unit tests import modules directly.
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    // Restore spies and stubbed globals after each test so tests stay independent.
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["app/**/*.test.ts"],
          exclude: ["app/lib/money.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["app/**/*.test.tsx"],
          setupFiles: ["./test/setup-dom.ts"],
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["app/**/*.{ts,tsx}"],
      exclude: [
        "app/**/*.test.{ts,tsx}",
        "app/**/testing/**",
        "app/routes.ts",
        "app/welcome/**",
      ],
      reporter: ["text-summary", "html", "lcov"],
    },
  },
});
