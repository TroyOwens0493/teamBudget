import { updateProfile } from "firebase/auth";
import { serverTimestamp, updateDoc } from "firebase/firestore";

import { toDatabaseServiceError, throwInvalidInput } from "~/lib/firestore-errors";
import { getFirebaseClientServices, isFirebaseClientAvailable } from "~/lib/firebase.client";
import { userProfileDocRef } from "~/lib/firestore-refs";
import {
  ensureUserProfileForAuthUser,
  getUserProfileByUid,
} from "~/lib/user-profile.client";
import type { UserProfile } from "~/models/firestore";

export type UserProfileUpdateInput = {
  displayName?: string;
  email?: string | null;
};

function assertClient(): void {
  if (!isFirebaseClientAvailable()) {
    throwInvalidInput("Firestore services are only available in browser runtime.");
  }
}

function assertDisplayName(name: string): void {
  if (!name.trim()) {
    throwInvalidInput("Display name is required.");
  }

  if (name.trim().length > 80) {
    throwInvalidInput("Display name must be 80 characters or less.");
  }
}

function assertEmail(email: string | null | undefined): void {
  if (email === undefined || email === null) {
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throwInvalidInput("Email address is invalid.");
  }
}

export async function getCurrentUserProfile(uid: string): Promise<UserProfile | null> {
  assertClient();

  try {
    return await getUserProfileByUid(uid);
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not load user profile.");
  }
}

export async function updateCurrentUserProfile(
  authUser: { uid: string; displayName: string | null },
  updates: UserProfileUpdateInput
): Promise<void> {
  assertClient();

  const hasChanges = updates.displayName !== undefined || updates.email !== undefined;

  if (!hasChanges) {
    throwInvalidInput("At least one profile field is required.");
  }

  if (updates.displayName !== undefined) {
    assertDisplayName(updates.displayName);
  }

  assertEmail(updates.email);

  try {
    const { db, auth } = getFirebaseClientServices();
    await ensureUserProfileForAuthUser(
      auth.currentUser ?? {
        uid: authUser.uid,
        displayName: authUser.displayName,
        email: updates.email ?? null,
      }
    );

    await updateDoc(userProfileDocRef(db, authUser.uid), {
      ...(updates.displayName !== undefined ? { displayName: updates.displayName.trim() } : {}),
      ...(updates.email !== undefined ? { email: updates.email } : {}),
      updatedAt: serverTimestamp(),
    });

    if (updates.displayName !== undefined && auth.currentUser) {
      await updateProfile(auth.currentUser, {
        displayName: updates.displayName.trim(),
      });
    }
  } catch (error: unknown) {
    throw toDatabaseServiceError(error, "Could not update user profile.");
  }
}
