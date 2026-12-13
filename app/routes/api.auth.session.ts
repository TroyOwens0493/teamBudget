import { data } from "react-router";

import { requireCsrf } from "~/.server/csrf";
import {
  createFirebaseSessionCookie,
  FIREBASE_SESSION_COOKIE_NAME,
  FIREBASE_SESSION_MAX_AGE_SECONDS,
  verifyFirebaseIdToken,
} from "~/.server/firebase-admin";
import { CsrfError } from "~/.server/csrf";

export async function action({ request }: { request: Request }) {
  if (request.method !== "POST") {
    return data({ error: "Method not allowed." }, { status: 405 });
  }

  try {
    requireCsrf(request);
  } catch (error) {
    if (error instanceof CsrfError) {
      return data({ error: error.message }, { status: error.status });
    }
    throw error;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return data({ error: "The request body must be JSON." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null || !("idToken" in body) || typeof body.idToken !== "string") {
    return data({ error: "Missing Firebase ID token." }, { status: 400 });
  }

  try {
    await verifyFirebaseIdToken(body.idToken);
    const sessionCookie = await createFirebaseSessionCookie(body.idToken);
    const secure = process.env.NODE_ENV === "production";

    return data(
      { ok: true },
      {
        headers: {
          "Set-Cookie": `${FIREBASE_SESSION_COOKIE_NAME}=${encodeURIComponent(sessionCookie)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${FIREBASE_SESSION_MAX_AGE_SECONDS}${secure ? "; Secure" : ""}`,
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.warn("Could not create Firebase session cookie:", error);
    return data(
      { error: "The Firebase login session could not be established." },
      { status: 401 },
    );
  }
}
