import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router";

import { useAuth } from "~/auth/AuthProvider";
import { toAuthErrorMessage } from "~/lib/auth-errors";

const PRIMARY_NAV_ITEMS = [
  { to: "/", label: "Monthly Budget" },
  { to: "/bank", label: "Bank Sync" },
  { to: "/dashboard", label: "Account" },
] as const;

const UPCOMING_ITEMS = ["Shared Budgets"] as const;

export function AuthenticatedHeader() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");

  const displayName = user?.displayName?.trim() || user?.email || "Team Budget User";

  const onLogout = async () => {
    setErrorMessage("");
    setIsLoggingOut(true);

    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error: unknown) {
      setErrorMessage(toAuthErrorMessage(error));
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <header className="topbar auth-topbar">
      <Link className="brand" to="/" aria-label="Team Budget home">
        <span className="brand-mark" aria-hidden="true">
          TB
        </span>
        <span>team budget</span>
      </Link>

      <button
        type="button"
        className="auth-menu-button"
        onClick={() => setMenuOpen((open) => !open)}
        aria-expanded={menuOpen}
        aria-controls="authenticated-nav"
      >
        Menu
      </button>

      <nav id="authenticated-nav" className={`auth-nav ${menuOpen ? "is-open" : ""}`} aria-label="Primary navigation">
        {PRIMARY_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `auth-nav-link ${isActive ? "is-active" : ""}`}
            onClick={() => setMenuOpen(false)}
          >
            {item.label}
          </NavLink>
        ))}

        {UPCOMING_ITEMS.map((label) => (
          <span key={label} className="auth-nav-link upcoming" aria-label={`${label} coming soon`}>
            {label}
          </span>
        ))}
      </nav>

      <div className="auth-account">
        <span className="auth-account-name">{displayName}</span>
        <button type="button" className="auth-logout-button" onClick={onLogout} disabled={isLoggingOut}>
          {isLoggingOut ? "Logging out..." : "Log out"}
        </button>
      </div>

      {errorMessage ? (
        <p className="auth-header-error" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </header>
  );
}
