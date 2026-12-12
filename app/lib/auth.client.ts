import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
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
  try {
    await sendEmailVerification(credential.user);
  } catch (error) {
    console.warn("Could not send verification email after registration", error);
  }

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

export async function sendEmailVerificationLink(): Promise<void> {
  const { auth } = getFirebaseClientServices();
  const user = auth.currentUser;

  if (user) {
    await sendEmailVerification(user);
  } else {
    throw new Error("No user is currently signed in.");
  }
}

export async function reloadUser(): Promise<void> {
  const { auth } = getFirebaseClientServices();
  const user = auth.currentUser;

  if (user) {
    await user.reload();
  } else {
    throw new Error("No user is currently signed in.");
  }
}
