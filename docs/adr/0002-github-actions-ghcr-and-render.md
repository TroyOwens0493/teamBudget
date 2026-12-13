# 0002. Use GitHub Actions, GitHub Container Registry, and Render for CI/CD

- Status: Proposed (the team must agree on the host)
- Date: 2026-12-01
- Owner: Troy

## Context

The plan asks for automated tests, type checks, and builds, and for automated
production deployment. The app is a server-rendered React Router app. It needs
a Node server, not only static hosting. Plaid webhooks also need a public
https URL. The repository already has a Dockerfile.

## Decision

- **GitHub Actions** runs CI on every pull request and on every push to `main`:
  typecheck, unit tests with coverage, build, Playwright tests, and a Docker
  build.
- After CI passes on `main`, the **Deploy** workflow builds the Docker image and
  pushes it to **GitHub Container Registry** (`ghcr.io`) with two tags: `latest`
  and the commit SHA. This needs no account beyond GitHub.
- The workflow then calls the host's **deploy hook** URL (the `DEPLOY_HOOK_URL`
  secret). We propose **Render**: its free web service runs a Docker image and
  has deploy hooks. Any host with a deploy hook (Railway, Fly.io, Cloud Run with
  a small script) can replace it by changing only that secret.
- The workflow waits until `/healthz` on `PRODUCTION_URL` reports the new
  commit SHA, so a failed deploy turns the run red.

## Consequences

- Deploys happen only from `main`, only after every check passes.
- If `DEPLOY_HOOK_URL` is not set, the image is still published, and the deploy
  step is skipped with a notice. Nothing fails before the host is set up.
- Render's free plan stops the server after 15 minutes without traffic. The
  first request after that takes about a minute. That is acceptable for a class
  demo. Open the site a few minutes before the presentation.
- Bank data is persisted in Firestore through a server-only store, so Render
  restarts do not lose bank connections or transactions.
