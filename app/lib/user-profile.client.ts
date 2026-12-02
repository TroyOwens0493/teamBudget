import type { User } from "firebase/auth";
import { getDoc, runTransaction, serverTimestamp } from "firebase/firestore";

import { getFirebaseClientServices, isFirebaseClientAvailable } from "~/lib/firebase.client";
import { userProfileDocRef } from "~/lib/firestore-refs";
import { parseUserProfileDoc, type UserProfile } from "~/models/firestore";

export type EnsureUserProfileResult = {
  created: boolean;
};

export type UserProfileSeed = {
  uid: string;
  displayName: string | null;
  email: string | null;
};

function getSafeDisplayName(user: UserProfileSeed): string {
  const displayName = user.displayName?.trim();
  if (!displayName) {
    return "Team Budget User";
  }

  return displayName;
}

export async function ensureUserProfileForAuthUser(user: UserProfileSeed): Promise<EnsureUserProfileResult> {
  if (!isFirebaseClientAvailable()) {
    return { created: false };
  }

  const { db } = getFirebaseClientServices();
  const userRef = userProfileDocRef(db, user.uid);
  let created = false;

  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(userRef);

    if (existing.exists()) {
      return;
    }

    created = true;
    transaction.set(userRef, {
      displayName: getSafeDisplayName(user),
      email: user.email ?? null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  return { created };
}

export async function getUserProfileByUid(uid: string): Promise<UserProfile | null> {
  if (!isFirebaseClientAvailable()) {
    return null;
  }

  const { db } = getFirebaseClientServices();
  const userRef = userProfileDocRef(db, uid);
  const snapshot = await getDoc(userRef);

  if (!snapshot.exists()) {
    return null;
  }

  const profile = parseUserProfileDoc(snapshot.data());

  return {
    uid: snapshot.id,
    ...profile,
  };
}
