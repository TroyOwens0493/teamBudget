import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

type FirebaseClientServices = {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
};

let firebaseClientServices: FirebaseClientServices | null = null;

function getRequiredEnv(name: keyof ImportMetaEnv): string {
  const value = import.meta.env[name];

  if (!value) {
    throw new Error(`Missing Firebase environment variable: ${name}`);
  }

  return value;
}

function getFirebaseConfig(): FirebaseOptions {
  return {
    apiKey: getRequiredEnv("VITE_FIREBASE_API_KEY"),
    authDomain: getRequiredEnv("VITE_FIREBASE_AUTH_DOMAIN"),
    projectId: getRequiredEnv("VITE_FIREBASE_PROJECT_ID"),
    storageBucket: getRequiredEnv("VITE_FIREBASE_STORAGE_BUCKET"),
    messagingSenderId: getRequiredEnv("VITE_FIREBASE_MESSAGING_SENDER_ID"),
    appId: getRequiredEnv("VITE_FIREBASE_APP_ID"),
  };
}

function getOrCreateFirebaseApp(): FirebaseApp {
  if (getApps().length > 0) {
    return getApp();
  }

  return initializeApp(getFirebaseConfig());
}

export function isFirebaseClientAvailable(): boolean {
  return typeof window !== "undefined";
}

export function getFirebaseClientServices(): FirebaseClientServices {
  if (!isFirebaseClientAvailable()) {
    throw new Error(
      "Firebase client services were requested during server rendering. Call this only in browser code."
    );
  }

  if (firebaseClientServices) {
    return firebaseClientServices;
  }

  const app = getOrCreateFirebaseApp();

  firebaseClientServices = {
    app,
    auth: getAuth(app),
    db: getFirestore(app),
  };

  return firebaseClientServices;
}
