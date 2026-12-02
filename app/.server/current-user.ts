import { createCookieSessionStorage, type SessionStorage } from "react-router";

/**
 * TEMPORARY stand-in for Firebase Authentication.
 *
 * Until login is ready, each browser gets an anonymous user ID in a signed,
 * HTTP-only cookie. That keeps one visitor's bank connections separate from
 * another's on a shared demo server. When Firebase Auth is merged, change
 * `requireUserId` to return the signed-in Firebase user's UID (and redirect to
 * the login page when no one is signed in). Callers do not need to change.
 */

const DEV_ONLY_SECRET = "team-budget-dev-only-secret";

function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Set SESSION_SECRET before you run the app in production.");
  }
  return DEV_ONLY_SECRET;
}

interface SessionData {
  userId: string;
}

let storage: SessionStorage<SessionData> | null = null;

function getStorage(): SessionStorage<SessionData> {
  storage ??= createCookieSessionStorage<SessionData>({
    cookie: {
      name: "__team_budget_user",
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      secrets: [sessionSecret()],
      maxAge: 60 * 60 * 24 * 30,
    },
  });
  return storage;
}

export interface CurrentUser {
  userId: string;
  /** Headers to add to the response, for example a new session cookie. */
  headers: Headers;
}

export async function requireUserId(request: Request): Promise<CurrentUser> {
  const sessionStorage = getStorage();
  const session = await sessionStorage.getSession(request.headers.get("Cookie"));
  const headers = new Headers();

  let userId = session.get("userId");
  if (!userId) {
    userId = `anon_${crypto.randomUUID()}`;
    session.set("userId", userId);
    headers.append("Set-Cookie", await sessionStorage.commitSession(session));
  }
  return { userId, headers };
}
