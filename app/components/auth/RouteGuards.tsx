import { Navigate, useLocation } from "react-router";

import { useAuth } from "~/auth/AuthProvider";

function AuthLoadingState() {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <p className="text-center text-gray-700">Checking authentication...</p>
    </main>
  );
}

function getRedirectTarget(search: string, fallbackPath: string): string {
  const params = new URLSearchParams(search);
  const next = params.get("redirect");

  if (!next || !next.startsWith("/")) {
    return fallbackPath;
  }

  return next;
}

export function ProtectedRouteGate({ children }: { children: React.ReactNode }) {
  const { user, initializing } = useAuth();
  const location = useLocation();

  if (initializing) {
    return <AuthLoadingState />;
  }

  if (!user) {
    const redirect = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }

  return <>{children}</>;
}

export function PublicOnlyRouteGate({ children }: { children: React.ReactNode }) {
  const { user, initializing } = useAuth();
  const location = useLocation();

  if (initializing) {
    return <AuthLoadingState />;
  }

  if (user) {
    return <Navigate to={getRedirectTarget(location.search, "/dashboard")} replace />;
  }

  return <>{children}</>;
}
