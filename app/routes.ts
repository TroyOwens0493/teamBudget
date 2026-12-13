import { type RouteConfig, index, route } from "@react-router/dev/routes";

const routes: RouteConfig = [
	index("routes/home.tsx"),
	route("bank", "routes/bank.tsx"),
	route("login", "routes/login.tsx"),
	route("register", "routes/register.tsx"),
	route("forgot-password", "routes/forgot-password.tsx"),
	route("dashboard", "routes/dashboard.tsx"),
	route("api/plaid/link-token", "routes/api.plaid.link-token.ts"),
	route("api/plaid/webhook", "routes/api.plaid.webhook.ts"),
	route("healthz", "routes/healthz.ts"),
	route("shared", "routes/shared.tsx"),
	route("api/auth/csrf", "routes/api.auth.csrf.ts"),
	route("api/auth/session", "routes/api.auth.session.ts"),
	route("api/auth/logout", "routes/api.auth.logout.ts"),
];

if (import.meta.env.DEV) {
	routes.push(route("dev/firestore-test", "routes/dev.firestore-test.tsx"));
}

export default routes satisfies RouteConfig;
