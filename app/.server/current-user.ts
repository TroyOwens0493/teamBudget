import {
  FIREBASE_SESSION_COOKIE_NAME,
  verifyFirebaseIdToken,
  verifyFirebaseSessionCookie,
} from "~/.server/firebase-admin";

export class AuthError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

function parseCookies(headerValue: string | null): Record<string, string> {
  if (!headerValue) {
    return {};
  }

  return headerValue
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .reduce<Record<string, string>>((cookies, part) => {
      const equals = part.indexOf("=");
      if (equals <= 0) {
        return cookies;
      }

      const key = part.slice(0, equals).trim();
      const value = part.slice(equals + 1).trim();
      cookies[key] = decodeURIComponent(value);
      return cookies;
    }, {});
}

function bearerToken(request: Request): string | null {
  const authorization = request.headers.get("Authorization");
  if (!authorization) {
    return null;
  }

  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  return match?.[1] ?? null;
}

function requestSessionCookie(request: Request): string | null {
  const cookies = parseCookies(request.headers.get("Cookie"));
  return cookies[FIREBASE_SESSION_COOKIE_NAME] ?? null;
}

export async function requireUserId(request: Request): Promise<string> {
  const sessionCookie = requestSessionCookie(request);

  try {
    if (sessionCookie) {
      return await verifyFirebaseSessionCookie(sessionCookie);
    }

    const bearer = bearerToken(request);
    const allowBearerFallback =
      process.env.NODE_ENV !== "production" || process.env.E2E_BEARER_AUTH === "true";
    if (bearer && allowBearerFallback) {
      return await verifyFirebaseIdToken(bearer);
    }

    throw new AuthError(401, "Sign in to continue.");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (
      message.includes("Could not load the default credentials") ||
      message.includes("FIREBASE_ADMIN") ||
      message.includes("service account")
    ) {
      throw new AuthError(
        503,
        "Server authentication is not configured. Set Firebase Admin credentials."
      );
    }

    console.warn("Server auth verification failed:", error);
    throw new AuthError(401, "Your session is invalid or expired. Please sign in again.");
  }
}
