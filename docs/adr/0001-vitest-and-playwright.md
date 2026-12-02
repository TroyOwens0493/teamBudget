# 0001. Use Vitest for unit tests and Playwright for end-to-end tests

- Status: Accepted
- Date: 2026-12-01
- Owner: Troy

## Context

The project plan asks for unit tests for each feature and end-to-end tests for
the critical user flows. The app uses Vite, React, and TypeScript.

## Decision

- **Vitest** runs unit tests and component tests. It uses the same Vite
  transform as the app, so TypeScript and path aliases (`~/…`) work with no
  extra setup.
  - Files named `*.test.ts` run in Node (`unit` project).
  - Files named `*.test.tsx` run in jsdom with Testing Library (`dom` project).
- **Playwright** runs end-to-end tests against a production build, because the
  service worker only runs in production. It tests desktop Chrome and a mobile
  Chrome viewport (Pixel 7).
- Playwright always starts its own server on `E2E_PORT` (default 4173) and
  never reuses a running one, so a teammate's dev server cannot change results.

## Consequences

- Each teammate writes tests next to their code, for example
  `app/features/budget/totals.test.ts`.
- Tests for code that calls an outside service (Plaid, Firebase) replace the
  network call, not the service's SDK, so the real SDK code still runs.
- End-to-end tests take longer than unit tests because they build the app first.
  Set `E2E_SKIP_BUILD=1` to reuse an existing build.
