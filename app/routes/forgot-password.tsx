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
      <main className="mx-auto max-w-md px-4 py-10">
        <h1 className="text-2xl font-semibold">Reset password</h1>
        <p className="mt-2 text-sm text-gray-600">Enter your email and we will send reset instructions.</p>

        <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
          <div>
            <label htmlFor="forgot-email" className="block text-sm font-medium">
              Email
            </label>
            <input
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="email"
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

          {errorMessage ? (
            <p className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {errorMessage}
            </p>
          ) : null}

          {successMessage ? (
            <p className="rounded border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-700" role="status">
              {successMessage}
            </p>
          ) : null}

          <button
            type="submit"
            className="w-full rounded bg-blue-600 px-4 py-2 font-medium text-white disabled:opacity-60"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Sending..." : "Send reset email"}
          </button>
        </form>

        <p className="mt-4 text-sm">
          Back to{" "}
          <Link to="/login" className="text-blue-700 underline">
            login
          </Link>
        </p>
      </main>
    </PublicOnlyRouteGate>
  );
}
