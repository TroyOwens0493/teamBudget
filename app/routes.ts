import { type RouteConfig, index, route } from "@react-router/dev/routes";

const routes: RouteConfig = [
	index("routes/home.tsx"),
	route("login", "routes/login.tsx"),
	route("register", "routes/register.tsx"),
	route("forgot-password", "routes/forgot-password.tsx"),
	route("dashboard", "routes/dashboard.tsx"),
];

if (import.meta.env.DEV) {
	routes.push(route("dev/firestore-test", "routes/dev.firestore-test.tsx"));
}

export default routes satisfies RouteConfig;
