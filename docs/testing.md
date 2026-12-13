# Testing

| Command | What it runs |
| --- | --- |
| `npm test` | All unit and component tests once (Vitest). |
| `npm run test:watch` | Vitest in watch mode. |
| `npm run test:coverage` | Vitest with a coverage report in `coverage/`. |
| `npm run test:e2e` | Builds the app and runs Playwright tests in `e2e/`. |
| `npm run test:e2e:ui` | Playwright's interactive UI. |
| `npm run check` | Typecheck, unit tests, and build: the same as the first CI job. |

The decision record is [ADR 0001](adr/0001-vitest-and-playwright.md).

## Unit tests

Put the test next to the code and name it `*.test.ts`. These tests run in Node.

```ts
// app/features/budget/totals.test.ts
import { describe, expect, it } from "vitest";
import { remainingCents } from "./totals";

describe("remainingCents", () => {
  it("is zero when every dollar is assigned", () => {
    expect(remainingCents({ incomeCents: 500000, assignedCents: [300000, 200000] })).toBe(0);
  });
});
```

## Component tests

Name the file `*.test.tsx`. These tests run in jsdom with
[Testing Library](https://testing-library.com/docs/react-testing-library/intro/),
and matchers such as `toBeInTheDocument()` are set up already. Find elements by
role and name, the way a user or screen reader would.

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CategoryRow } from "./CategoryRow";

it("calls onDelete when the delete button is clicked", async () => {
  const onDelete = vi.fn();
  render(<CategoryRow name="Groceries" onDelete={onDelete} />);
  await userEvent.click(screen.getByRole("button", { name: "Delete Groceries" }));
  expect(onDelete).toHaveBeenCalledOnce();
});
```

Examples in this repo: `app/features/bank-sync/components/*.test.tsx`.

## End-to-end tests

Playwright tests live in `e2e/`. They run against a production build in desktop
Chrome and a mobile Chrome viewport. Playwright starts its own server on port
4173 (change it with `E2E_PORT`).

The first time, install the browser:

```bash
npx playwright install chromium
```

To skip the build when you already built the app: `E2E_SKIP_BUILD=1 npm run test:e2e`.

The Plaid sandbox tests in `e2e/bank.spec.ts` run only when `PLAID_CLIENT_ID`
and `PLAID_SECRET` are set in your shell. Without them, the tests check that the
bank page explains that bank sync is not set up.

Critical flows to add when the features exist: sign up and sign in, create a
monthly budget and balance it, open a saved budget, and share a budget.
