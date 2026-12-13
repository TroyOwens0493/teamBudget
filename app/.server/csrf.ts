import { timingSafeEqual, randomBytes } from "node:crypto";

export const CSRF_COOKIE_NAME = "team_budget_csrf";
export const CSRF_HEADER_NAME = "x-team-budget-csrf";

export class CsrfError extends Error {
  status = 403;

  constructor(message = "The request could not be verified. Refresh the page and try again.") {
    super(message);
    this.name = "CsrfError";
  }
}

export function createCsrfToken(): string {
  return randomBytes(32).toString("base64url");
}

export function parseCookies(headerValue: string | null): Record<string, string> {
  if (!headerValue) return {};

  return headerValue
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce<Record<string, string>>((cookies, part) => {
      const equals = part.indexOf("=");
      if (equals <= 0) return cookies;
      const key = part.slice(0, equals).trim();
      const value = part.slice(equals + 1).trim();
      cookies[key] = decodeURIComponent(value);
      return cookies;
    }, {});
}

function safeEqual(left: string, right: string): boolean {
  const leftBytes = Buffer.from(left);
  const rightBytes = Buffer.from(right);
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

function allowedOrigins(request: Request): Set<string> {
  const origins = new Set<string>();
  const requestOrigin = new URL(request.url).origin;
  origins.add(requestOrigin);

  const configuredOrigin = process.env.APP_ORIGIN?.trim();
  if (configuredOrigin) {
    try {
      origins.add(new URL(configuredOrigin).origin);
    } catch {
      // Invalid configuration is handled separately by deployment checks.
    }
  }

  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:5173");
    origins.add("http://127.0.0.1:5173");
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }

  return origins;
}

export function validateBrowserOrigin(request: Request): void {
  const originHeader = request.headers.get("Origin");
  const refererHeader = request.headers.get("Referer");
  let candidate: string | null = null;

  if (originHeader) {
    candidate = originHeader;
  } else if (refererHeader) {
    try {
      candidate = new URL(refererHeader).origin;
    } catch {
      candidate = null;
    }
  }

  if (!candidate) {
    throw new CsrfError("Missing browser origin.");
  }

  if (!allowedOrigins(request).has(candidate)) {
    throw new CsrfError("Cross-site request blocked.");
  }
}

export function requireCsrf(request: Request, submittedToken?: string): void {
  validateBrowserOrigin(request);

  const cookies = parseCookies(request.headers.get("Cookie"));
  const cookieToken = cookies[CSRF_COOKIE_NAME];
  const headerToken = request.headers.get(CSRF_HEADER_NAME) ?? submittedToken ?? null;

  if (!cookieToken || !headerToken || !safeEqual(cookieToken, headerToken)) {
    throw new CsrfError();
  }
}
