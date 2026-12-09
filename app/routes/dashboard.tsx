import { useState } from "react";

import { useAuth } from "~/auth/AuthProvider";
import { ProtectedRouteGate } from "~/components/auth/RouteGuards";
import { toAuthErrorMessage } from "~/lib/auth-errors";

export default function DashboardRoute() {
  const { user, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleLogout = async () => {
    setErrorMessage(null);
    setIsLoggingOut(true);

    try {
      await logout();
    } catch (error: unknown) {
      setErrorMessage(toAuthErrorMessage(error));
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <ProtectedRouteGate>
      <main className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-2xl font-semibold">Team Budget Dashboard</h1>
        <p className="mt-2 text-sm text-gray-600">Temporary protected route for upcoming budget features.</p>

        <section className="mt-6 rounded border border-gray-200 p-4">
          <h2 className="text-lg font-medium">Signed in user</h2>
          <p className="mt-2 text-sm">Display name: {user?.displayName ?? "Not set"}</p>
          <p className="text-sm">Email: {user?.email ?? "Unknown"}</p>
        </section>

        {errorMessage ? (
          <p className="mt-4 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {errorMessage}
          </p>
        ) : null}

        <button
          type="button"
          className="mt-6 rounded bg-gray-800 px-4 py-2 text-white disabled:opacity-60"
          onClick={handleLogout}
          disabled={isLoggingOut}
        >
          {isLoggingOut ? "Logging out..." : "Log out"}
        </button>
      </main>
    </ProtectedRouteGate>
  );
}
