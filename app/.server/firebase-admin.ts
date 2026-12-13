import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type ServiceAccount,
} from "firebase-admin/app";

let cachedAuth: Auth | null = null;
let cachedFirestore: Firestore | null = null;

function readServiceAccountFromEnv(): ServiceAccount | null {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (json) {
    const parsed = JSON.parse(json) as ServiceAccount;
    if (!parsed.projectId || !parsed.clientEmail || !parsed.privateKey) {
      throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is missing required fields.");
    }
    return parsed;
  }

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();

  if (!projectId && !clientEmail && !privateKey) {
    return null;
  }

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Set FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, and FIREBASE_ADMIN_PRIVATE_KEY together."
    );
  }

  return {
    projectId,
    clientEmail,
    privateKey,
  };
}

export function getFirebaseAdminAuth(): Auth {
  if (cachedAuth) {
    return cachedAuth;
  }

  if (getApps().length === 0) {
    const serviceAccount = readServiceAccountFromEnv();
    if (serviceAccount) {
      initializeApp({
        credential: cert(serviceAccount),
        projectId: serviceAccount.projectId,
      });
    } else {
      initializeApp({
        credential: applicationDefault(),
        projectId: process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID,
      });
    }
  }

  cachedAuth = getAuth();
  return cachedAuth;
}

export const FIREBASE_SESSION_COOKIE_NAME = "__session";
export const FIREBASE_SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;

export async function verifyFirebaseIdToken(idToken: string): Promise<string> {
  const decoded = await getFirebaseAdminAuth().verifyIdToken(idToken);
  return decoded.uid;
}

export async function createFirebaseSessionCookie(idToken: string): Promise<string> {
  return getFirebaseAdminAuth().createSessionCookie(idToken, {
    expiresIn: FIREBASE_SESSION_MAX_AGE_SECONDS * 1000,
  });
}

export async function verifyFirebaseSessionCookie(sessionCookie: string): Promise<string> {
  const decoded = await getFirebaseAdminAuth().verifySessionCookie(sessionCookie, true);
  return decoded.uid;
}

export async function revokeFirebaseUserSessions(uid: string): Promise<void> {
  await getFirebaseAdminAuth().revokeRefreshTokens(uid);
}

export function getFirebaseAdminFirestore(): Firestore {
  if (cachedFirestore) return cachedFirestore;
  getFirebaseAdminAuth();
  cachedFirestore = getFirestore();
  return cachedFirestore;
}
