import { data } from "react-router";

import { CsrfError, requireCsrf } from "~/.server/csrf";
import { requireUserId, AuthError } from "~/.server/current-user";
import {
  FIREBASE_SESSION_COOKIE_NAME,
  revokeFirebaseUserSessions,
} from "~/.server/firebase-admin";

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

  try {
    const uid = await requireUserId(request);
    await revokeFirebaseUserSessions(uid);
  } catch (error) {
    if (!(error instanceof AuthError)) {
      console.error("Could not revoke Firebase user sessions:", error);
    }
  }

  const secure = process.env.NODE_ENV === "production";
  return data(
    { ok: true },
    {
      headers: {
        "Set-Cookie": `${FIREBASE_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`,
        "Cache-Control": "no-store",
      },
    },
  );
}
