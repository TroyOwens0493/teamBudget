import { FirebaseError } from "firebase/app";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  "auth/email-already-in-use": "An account with this email already exists.",
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/invalid-credential": "Invalid email or password.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/too-many-requests": "Please wait before requesting another verification email.",
  "auth/weak-password": "Password is too weak. Use at least 8 characters.",
  "auth/network-request-failed": "Network error. Please check your connection and try again.",
};

export function toAuthErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    return AUTH_ERROR_MESSAGES[error.code] ?? "Authentication failed. Please try again.";
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "Authentication failed. Please try again.";
}

export function isPasswordResetNonDisclosureError(error: unknown): boolean {
  if (!(error instanceof FirebaseError)) {
    return false;
  }

  return error.code === "auth/user-not-found" || error.code === "auth/invalid-credential";
}
