import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("bank", "routes/bank.tsx"),
  route("api/plaid/link-token", "routes/api.plaid.link-token.ts"),
  route("api/plaid/webhook", "routes/api.plaid.webhook.ts"),
  route("healthz", "routes/healthz.ts"),
] satisfies RouteConfig;
