# Architecture Decision Records

Each record explains one decision: the context, what we chose, and what it
costs us. Add a new numbered file for each new decision. Do not rewrite an
accepted record. Write a new one that replaces it.

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-vitest-and-playwright.md) | Use Vitest for unit tests and Playwright for end-to-end tests | Accepted |
| [0002](0002-github-actions-ghcr-and-render.md) | Use GitHub Actions, GitHub Container Registry, and Render for CI/CD | Proposed |
| [0003](0003-hand-written-service-worker.md) | Write our own service worker and never cache user data | Accepted |
| [0004](0004-plaid-bank-sync.md) | Use Plaid `/transactions/sync` with webhooks for bank sync | Accepted |
