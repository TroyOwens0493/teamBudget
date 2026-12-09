# TeamBudget

TeamBudget is a responsive monthly budget dashboard built with React Router v7, TypeScript, and Vite. Its sample workspace demonstrates a zero-based budget: plan income, give each dollar a category, and keep an eye on spending as the month goes on.

## Dashboard features

- Responsive workspace navigation and budget overview for mobile and desktop.
- Editable monthly take-home income, category budgets, and spending.
- Custom categories with a live breakdown chart and allocation percentages.
- Spending progress, remaining category balances, and an income-to-budget balance.
- Previous/next month navigation and a comparison with the previous month's plan.
- Interactive three- and six-month budget-versus-spending trends, filterable by category; select a plotted month to open its budget.
- Automatic saving and restoration of monthly budgets in browser `localStorage`.
- Accessible form labels, keyboard focus indicators, semantic headings, and reduced-motion support.

The dashboard starts with sample July through December 2026 budgets so the analytics view has a useful history to explore. Changes are saved in the current browser and are not synced between devices or accounts. Firebase is not connected.

## Development

Use Node.js 24 and npm:

```bash
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

Run the TypeScript check and production build with:

```bash
npm run typecheck
npm run build
```

To serve the production build locally, run `npm start` after building.

## Accessibility and performance checks

The interface is designed with WCAG 2.1 AA practices in mind, including keyboard-operable controls, visible focus states, non-color chart labels, and responsive layouts. A formal WCAG conformance audit and Lighthouse performance/accessibility scores have not yet been run; verify these in the target browsers before release.
