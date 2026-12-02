import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type UserCredential,
} from "firebase/auth";

import { getFirebaseClientServices } from "~/lib/firebase.client";

export type RegisterInput = {
  displayName: string;
  email: string;
  password: string;
};

export async function registerWithEmail(input: RegisterInput): Promise<UserCredential> {
  const { auth } = getFirebaseClientServices();
  const credential = await createUserWithEmailAndPassword(auth, input.email, input.password);

  await updateProfile(credential.user, {
    displayName: input.displayName,
  });

  await credential.user.reload();

  return credential;
}

export async function loginWithEmail(email: string, password: string): Promise<UserCredential> {
  const { auth } = getFirebaseClientServices();
  return signInWithEmailAndPassword(auth, email, password);
}

export async function logoutCurrentUser(): Promise<void> {
  const { auth } = getFirebaseClientServices();
  await signOut(auth);
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { auth } = getFirebaseClientServices();
  await sendPasswordResetEmail(auth, email);
}
