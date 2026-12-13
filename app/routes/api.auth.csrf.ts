import { randomBytes } from "node:crypto";
import { data } from "react-router";

import type { Route } from "./+types/api.auth.csrf";

export async function loader({ request }: Route.LoaderArgs) {
  const token = randomBytes(32).toString("hex");

  return data(
    { csrfToken: token },
    {
      headers: {
        "Set-Cookie": `team_budget_csrf=${encodeURIComponent(token)}; Path=/; SameSite=Lax; Max-Age=${12 * 60 * 60}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
        "Cache-Control": "no-store",
      },
    },
  );
}
