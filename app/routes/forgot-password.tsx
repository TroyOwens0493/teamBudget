import { useState, type FormEvent } from "react";
import { Link } from "react-router";

import { useAuth } from "~/auth/AuthProvider";
import { PublicOnlyRouteGate } from "~/components/auth/RouteGuards";
import { isPasswordResetNonDisclosureError, toAuthErrorMessage } from "~/lib/auth-errors";
import { validateEmail } from "~/lib/auth-validation";

const PASSWORD_RESET_NOTICE =
  "If an account exists for that email, a password reset link has been sent.";

export default function ForgotPasswordRoute() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const emailError = validateEmail(email);
    if (emailError) {
      setErrorMessage(emailError);
      setSuccessMessage(null);
      return;
    }

    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      await resetPassword(email.trim());
      setSuccessMessage(PASSWORD_RESET_NOTICE);
    } catch (error: unknown) {
      if (isPasswordResetNonDisclosureError(error)) {
        setSuccessMessage(PASSWORD_RESET_NOTICE);
      } else {
        setErrorMessage(toAuthErrorMessage(error));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PublicOnlyRouteGate>
      <main className="auth-shell">
        <section className="auth-card" aria-labelledby="forgot-password-title">
          <p className="eyebrow">ACCOUNT RECOVERY</p>
          <h1 id="forgot-password-title">Reset password</h1>
          <p className="page-description">Enter your email and we will send reset instructions.</p>

          <form className="auth-form" onSubmit={onSubmit} noValidate>
            <div className="auth-field">
              <label htmlFor="forgot-email" className="auth-label">
              Email
              </label>
              <input
                id="forgot-email"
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

            {errorMessage ? (
              <p className="field-error" role="alert">
                {errorMessage}
              </p>
            ) : null}

            {successMessage ? (
              <p className="success-message" role="status">
                {successMessage}
              </p>
            ) : null}

            <button
              type="submit"
              className="auth-primary-button"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Sending..." : "Send reset email"}
            </button>
          </form>

          <p className="auth-links">
            Back to{" "}
            <Link to="/login" className="auth-link">
            login
            </Link>
          </p>
        </section>
      </main>
    </PublicOnlyRouteGate>
  );
}
