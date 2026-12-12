import { getAuth, type Auth } from "firebase-admin/auth";
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type ServiceAccount,
} from "firebase-admin/app";

let cachedAuth: Auth | null = null;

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

export async function verifyFirebaseIdToken(idToken: string): Promise<string> {
  const decoded = await getFirebaseAdminAuth().verifyIdToken(idToken);
  return decoded.uid;
}
