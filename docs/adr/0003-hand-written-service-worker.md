# 0003. Write our own service worker and never cache user data

- Status: Accepted
- Date: 2026-12-01
- Owner: Troy

## Context

The plan asks for an installable app that caches essential assets and protects
cached user data. Pages are rendered on the server and contain the signed-in
user's budget. Libraries such as `vite-plugin-pwa` (Workbox) do not support
React Router's framework mode directly.

## Decision

- Write a small service worker in TypeScript (`app/pwa/sw.ts`). A Vite plugin
  (`build-tools/service-worker-plugin.ts`) builds it to `/sw.js` after the
  client build and inserts the list of hashed asset files to precache.
- The rules for each request live in `app/pwa/cache-policy.ts`, which has unit
  tests:
  - Hashed files in `/assets/`: cache first.
  - Public files (icons, manifest, offline page) and Google Fonts: answer from
    the cache, then refresh in the background.
  - **Pages, route data (`*.data`), and `/api/*`: never cached.** If a page
    load fails because the device is offline, show `/offline.html`.
- `clearCachedUserData()` in `app/pwa/clear-user-data.ts` runs on sign-out. It
  deletes runtime caches and runs cleanups that other features register with
  `onClearUserData()`, such as clearing Firestore's offline data.
- The service worker only runs in production builds.

## Consequences

- No user's budget is ever stored in the HTTP cache, so a shared device does not
  leak one user's data to the next.
- Offline, the app shows the offline page instead of the last budget. Offline
  budget viewing (and the stretch goal, offline editing) should use Firestore's
  offline persistence, which stores data per signed-in user and which
  `clearCachedUserData()` can clear. That needs the Firebase work first.
- We own about 150 lines of service worker code instead of a library.
