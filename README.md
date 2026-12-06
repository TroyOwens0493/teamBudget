# Team Budget

Team Budget is a web app for monthly zero-based budgeting. Users enter their planned income, create their own categories, and assign every dollar to a category. The final project is due December 15, 2026.

## Current features

- Plan monthly income and create, rename, assign amounts to, or remove budget categories.
- See assigned totals and whether money remains to assign, the budget is balanced, or assignments exceed income.
- Save budgets locally and reopen previously saved months.
- Currency values are calculated and persisted as whole cents.

## Technical plan and integration

- Use React Router v7 in Framework Mode for the frontend and backend. The starter includes TypeScript, Vite, Tailwind CSS, and server-side rendering.
- The current `localBudgetRepository` stores budgets in browser local storage so the budgeting workflow can be developed before Firebase is ready. Replace this adapter with a Firestore implementation of `BudgetRepository` in `app/lib/budgetRepository.client.ts`; the budget screen uses that interface instead of calling Firebase directly.

Bank transaction imports, recurring bill calculations, and offline editing remain future work.

## Local development

Use Node.js 24 and npm. Install dependencies and start the development server.

```bash
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The starter displays the default React Router welcome page and runs without Firebase credentials.

To check types, build the app, and run the production build locally, use these commands.

```bash
npm run typecheck
npm run build
npm test
npm start
```
