# Team Budget

Team Budget is a web app for monthly zero-based budgeting. Users enter their planned income, create their own categories, and assign every dollar to a category. The final project is due December 15, 2026.

## Project requirements

- Let users enter the total income they expect for a month.
- Let users create their own budget categories and set an amount for each category.
- Show the difference between planned income and the total assigned to categories. A positive balance means there is money left to assign. A negative balance means the plan is over budget. The budget is balanced when the difference is zero.
- Save each monthly budget so users can open it again.

## Technical plan

- Use React Router v7 in Framework Mode for the frontend and backend. The starter includes TypeScript, Vite, Tailwind CSS, and server-side rendering.
- Use Firebase for budget storage. Cloud Firestore is the starting choice. The team can consider a relational option if the data model calls for it.
- Use Plaid to sync bank transactions. See [docs/bank-sync.md](docs/bank-sync.md).
- Make the app an installable Progressive Web App. See [docs/pwa.md](docs/pwa.md).
- Use Vitest, Playwright, and GitHub Actions for tests, CI, and deployment.

The first version focuses on planning a monthly budget, with bank sync as an advanced feature. Recurring bill calculations by payday are an idea for later.

## Local development

Use Node.js 24 and npm. Install dependencies and start the development server.

```bash
npm ci
cp .env.example .env   # optional: add Plaid keys here
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The app runs without Firebase or Plaid credentials. Without Plaid keys, the bank page at `/bank` says that bank sync is not set up. See [.env.example](.env.example) for every setting.

To check types, build the app, and run the production build locally, use these commands.

```bash
npm run typecheck
npm run build
SESSION_SECRET=dev npm start
```

## Tests

```bash
npm test                          # unit and component tests (Vitest)
npx playwright install chromium   # first time only
npm run test:e2e                  # end-to-end tests (Playwright)
npm run check                     # typecheck + unit tests + build, like CI
```

See [docs/testing.md](docs/testing.md) for how to write tests.

## Continuous integration and deployment

Every pull request runs the typecheck, unit tests, build, Playwright tests, and a Docker build in GitHub Actions. After CI passes on `main`, the Deploy workflow publishes a Docker image to GitHub Container Registry and deploys it. See [docs/deployment.md](docs/deployment.md) for the one-time host setup.

## Documentation

- [Testing](docs/testing.md)
- [Bank sync with Plaid](docs/bank-sync.md)
- [Progressive Web App](docs/pwa.md)
- [Deployment](docs/deployment.md)
- [Server API](docs/api.md)
- [Architecture Decision Records](docs/adr/README.md)
