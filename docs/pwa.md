# Progressive Web App

Team Budget can be installed on phones and computers, and it shows an offline
page when there is no connection. The decision record is
[ADR 0003](adr/0003-hand-written-service-worker.md).

## What is in place

| Part | File |
| --- | --- |
| Web app manifest | `public/manifest.webmanifest` |
| Icons (placeholders) | `public/icons/`, `public/favicon.ico` |
| Offline page | `public/offline.html` |
| Service worker | `app/pwa/sw.ts` → built to `/sw.js` |
| Caching rules | `app/pwa/cache-policy.ts` |
| Build step | `build-tools/service-worker-plugin.ts` |
| Registration | `app/pwa/register-service-worker.ts`, called from `app/root.tsx` |
| Sign-out cleanup | `app/pwa/clear-user-data.ts` |

The service worker only runs in production builds. To try it locally:

```bash
npm run build
SESSION_SECRET=dev npm start
```

Open <http://localhost:3000>. In Chrome DevTools, open **Application →
Service workers** and **Application → Manifest**. Chrome shows an install icon
in the address bar. To test offline mode, check **Offline** in the Network tab
and reload.

## What is cached

| Request | Rule |
| --- | --- |
| `/assets/*` (hashed JS and CSS) | Cached at install time. Served from the cache. |
| Icons, manifest, offline page, Google Fonts | Served from the cache and refreshed in the background. |
| Pages, `*.data`, `/api/*` | **Never cached.** They can contain a user's budget or bank data. |

## For the rest of the team

- **Sign-out (Firebase Auth):** call `clearCachedUserData()` from
  `app/pwa/clear-user-data.ts` when a user signs out. To clear more data at the
  same time, such as Firestore's offline cache, register it once at startup:

  ```ts
  import { onClearUserData } from "~/pwa/clear-user-data";
  import { clearIndexedDbPersistence, terminate } from "firebase/firestore";

  onClearUserData(async () => {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  });
  ```

- **Branding (UI/UX):** the icons and the theme color (`#1d4ed8`) are
  placeholders. To change them, edit `public/icons/icon.svg`, export the PNG
  sizes listed in the manifest, and update `theme_color` in the manifest and the
  `theme-color` meta tag in `app/root.tsx`.
- **Offline budgets (stretch goal):** use Firestore offline persistence so a
  signed-in user can read and edit recent budgets offline. The service worker
  does not need to cache pages for that.
