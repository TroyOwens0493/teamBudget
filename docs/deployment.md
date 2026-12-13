# Deployment

The decision record is [ADR 0002](adr/0002-github-actions-ghcr-and-render.md).
The proposed host is Render. The team still needs to agree on it.

## Pipeline

```mermaid
flowchart LR
    PR[Pull request] --> CI
    Push[Push to main] --> CI
    CI["CI workflow<br/>typecheck · unit tests · build<br/>Playwright · Docker build"]
    CI -->|passes on main| Publish["Deploy workflow<br/>push image to ghcr.io"]
    Publish --> Hook["Call DEPLOY_HOOK_URL"]
    Hook --> Host["Render pulls<br/>ghcr.io/…/teambudget:latest"]
    Host --> Verify["Wait until /healthz<br/>reports the new commit"]
```

- **CI** (`.github/workflows/ci.yml`) runs on every pull request and every push
  to `main`.
- **Deploy** (`.github/workflows/deploy.yml`) runs after CI passes on `main`, or
  by hand from **Actions → Deploy → Run workflow** with `main` selected. Manual
  runs from other branches do nothing.

## One-time setup

These steps need accounts and repository admin access, so a person must do them.

1. **Protect `main`.** In GitHub, open **Settings → Branches → Add rule** for
   `main`. Turn on "Require a pull request before merging" and "Require status
   checks to pass", and pick the three CI jobs.
2. **Run Deploy once** from the Actions tab so the image exists at
   `ghcr.io/<owner>/teambudget`.
3. **Let Render pull the image.** Either make the package public (GitHub →
   your profile → **Packages → teambudget → Package settings → Change
   visibility**), or give Render a registry credential: a GitHub personal access
   token with only the `read:packages` scope.
4. **Create the Render service.** In Render, choose **New → Web Service →
   Existing image**, and enter `ghcr.io/<owner>/teambudget:latest`.
   - Health check path: `/healthz`
   - Environment variables: see the table below.
5. **Connect GitHub to Render.**
   - Copy the service's **Deploy Hook** URL (Settings → Deploy Hook). In GitHub,
     add it as the repository secret `DEPLOY_HOOK_URL` (**Settings → Secrets and
     variables → Actions → New repository secret**).
   - Add the site URL, for example `https://team-budget.onrender.com`, as the
     repository **variable** `PRODUCTION_URL` (same page, **Variables** tab).
6. Push to `main` (or run Deploy by hand) and check that the run goes green.

## Environment variables on the host

| Name | Required | Value |
| --- | --- | --- |
| `APP_ORIGIN` | Yes | Public HTTPS origin, for example `https://team-budget.onrender.com`. Used for CSRF origin validation. |
| `FIREBASE_ADMIN_PROJECT_ID` | For server auth | Firebase project ID. |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | For server auth | Firebase Admin service-account email. |
| `FIREBASE_ADMIN_PRIVATE_KEY` | For server auth | Firebase Admin private key. Keep server-side only. |
| `PLAID_CLIENT_ID` | For bank sync | From the Plaid dashboard. |
| `PLAID_SECRET` | For bank sync | The **Sandbox** secret for the class demo. |
| `PLAID_ENV` | No | `sandbox` (default). |
| `PLAID_WEBHOOK_URL` | For real-time sync | `https://<your-site>/api/plaid/webhook` |
| Firebase client settings | Build-time secrets/variables | The six `VITE_FIREBASE_*` values used to build the browser bundle. |

`PORT`, `NODE_ENV`, and `APP_VERSION` are set by the Docker image.

## Repository secrets and variables

| Name | Kind | Used by |
| --- | --- | --- |
| `DEPLOY_HOOK_URL` | Secret | Deploy: starts a deploy on the host. Without it, the image is published and the deploy step is skipped. |
| `PRODUCTION_URL` | Variable | Deploy: checks that the new version is live. |
| `PLAID_CLIENT_ID`, `PLAID_SECRET` | Secrets (optional) | CI: run the Plaid sandbox end-to-end tests. |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | Secrets or variables | Docker browser builds. Use real project values for production. |

### Build-time GitHub variables/secrets

The Docker build requires these public Firebase browser values:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

Pass them as Docker build arguments in both CI and Deploy Docker builds.

## Check a live deployment

```bash
curl https://<your-site>/healthz
# {"status":"ok","version":"<commit SHA>"}
```

## Roll back

Run the image of an earlier commit. In Render, change the image tag from
`latest` to that commit's SHA (every image is also tagged with its SHA) and
deploy. Or revert the commit on `main`, and the pipeline deploys the revert.

## Run the Docker image locally

```bash
docker build --build-arg APP_VERSION=local -t teambudget .
docker run --rm -p 3000:3000 teambudget
```

## React Router action origins on Render

Render terminates HTTPS before forwarding traffic to the container. The React
Router server action check compares the browser `Origin` with the origin used to
construct the server-side request. In a Render deployment this may appear as an
HTTPS browser origin versus an HTTP internal request URL.

The framework allowlist is configured in `react-router.config.ts` using exact host
names, for example:

```ts
export default {
  ssr: true,
  allowedActionOrigins: ["teambudget-latest.onrender.com"],
} satisfies Config;
```

Keep this list limited to the deployed public host. Do not add wildcard origins,
and do not remove React Router's action-origin check or the application CSRF
session checks.

`APP_ORIGIN` remains the full public HTTPS origin used by application CSRF
validation. It is separate from `allowedActionOrigins`, which is a React Router
framework host allowlist. When the production hostname changes, update both the
`APP_ORIGIN` environment variable and the exact `allowedActionOrigins` host,
where applicable.
