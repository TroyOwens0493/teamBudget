import { useState, type FormEvent } from "react";
import { Link } from "react-router";

import { useAuth } from "~/auth/AuthProvider";
import { PublicOnlyRouteGate } from "~/components/auth/RouteGuards";
import { toAuthErrorMessage } from "~/lib/auth-errors";
import { validateDisplayName, validateEmail, validatePassword } from "~/lib/auth-validation";

export default function RegisterRoute() {
  const { register } = useAuth();
  const [displayName, setDisplayName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const displayNameError = validateDisplayName(displayName);
    if (displayNameError) {
      setErrorMessage(displayNameError);
      return;
    }

    const emailError = validateEmail(email);
    if (emailError) {
      setErrorMessage(emailError);
      return;
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      setErrorMessage(passwordError);
      return;
    }

    if (!confirmPassword) {
      setErrorMessage("Please confirm your password.");
      return;
    }

    if (confirmPassword !== password) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await register({
        displayName: displayName.trim(),
        email: email.trim(),
        password,
      });
    } catch (error: unknown) {
      setErrorMessage(toAuthErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PublicOnlyRouteGate>
      <main className="auth-shell">
        <section className="auth-card" aria-labelledby="register-title">
          <p className="eyebrow">JOIN TEAM BUDGET</p>
          <h1 id="register-title">Create account</h1>
          <p className="page-description">Set up your Team Budget login.</p>

          <form className="auth-form" onSubmit={onSubmit} noValidate>
            <div className="auth-field">
              <label htmlFor="register-display-name" className="auth-label">
              Display name
              </label>
              <input
                id="register-display-name"
                name="displayName"
                type="text"
                autoComplete="name"
                className="auth-input"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="register-email" className="auth-label">
              Email
              </label>
              <input
                id="register-email"
                name="email"
                type="email"
                autoComplete="email"
                className="auth-input"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="register-password" className="auth-label">
              Password
              </label>
              <input
                id="register-password"
                name="password"
                type="password"
                autoComplete="new-password"
                className="auth-input"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="register-confirm-password" className="auth-label">
              Confirm password
              </label>
              <input
                id="register-confirm-password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                className="auth-input"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>

            {errorMessage ? (
              <p className="field-error" role="alert">
                {errorMessage}
              </p>
            ) : null}

            <button
              type="submit"
              className="auth-primary-button"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Creating account..." : "Create account"}
            </button>
          </form>

          <p className="auth-links">
            Already have an account?{" "}
            <Link to="/login" className="auth-link">
            Log in
            </Link>
          </p>
        </section>
      </main>
    </PublicOnlyRouteGate>
  );
}
