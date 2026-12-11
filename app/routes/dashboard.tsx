import { Link } from "react-router";

import { useAuth } from "~/auth/AuthProvider";
import { ProtectedRouteGate } from "~/components/auth/RouteGuards";
import { AuthenticatedHeader } from "~/components/navigation/AuthenticatedHeader";

export default function DashboardRoute() {
  const { user } = useAuth();

  return (
    <ProtectedRouteGate>
      <main className="app-shell">
        <AuthenticatedHeader />

        <section className="page-heading" aria-labelledby="account-title">
          <div>
            <p className="eyebrow">ACCOUNT OVERVIEW</p>
            <h1 id="account-title">Welcome back</h1>
            <p className="page-description">Manage your account and jump back into your monthly budget plan.</p>
          </div>
        </section>

        <section className="budget-workspace dashboard-workspace" aria-label="Account details">
          <h2>Signed in account</h2>
          <p className="dashboard-detail">Display name: {user?.displayName ?? "Not set"}</p>
          <p className="dashboard-detail">Email: {user?.email ?? "Unknown"}</p>

          <div className="dashboard-actions">
            <Link to="/" className="save-button dashboard-link-button">
              Open monthly budget
            </Link>
          </div>
        </section>
      </main>
    </ProtectedRouteGate>
  );
}
