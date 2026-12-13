import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

const PROJECT_ID = "demo-team-budget-security";

const ownerUid = "owner_user_001";
const editorUid = "editor_user_001";
const viewerUid = "viewer_user_001";
const outsiderUid = "outsider_user_001";

const groupId = "group001";
const monthId = "2026-12";
const categoryId = "cat001";

const now = Timestamp.fromDate(new Date("2026-12-01T00:00:00.000Z"));

const rules = readFileSync(resolve(process.cwd(), "../../firestore.rules"), "utf8");

const testEnv = await initializeTestEnvironment({
  projectId: PROJECT_ID,
  firestore: {
    rules,
  },
});

async function seedData() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    await setDoc(doc(db, "users", ownerUid), {
      displayName: "Owner",
      email: "owner@example.test",
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "users", editorUid), {
      displayName: "Editor",
      email: "editor@example.test",
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "users", viewerUid), {
      displayName: "Viewer",
      email: "viewer@example.test",
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", groupId), {
      name: "Household",
      ownerUid,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", groupId, "members", ownerUid), {
      uid: ownerUid,
      role: "owner",
      joinedAt: now,
      addedByUid: ownerUid,
    });

    await setDoc(doc(db, "users", ownerUid, "groupMemberships", groupId), {
      groupId,
      role: "owner",
      groupName: "Household",
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", groupId, "members", editorUid), {
      uid: editorUid,
      role: "editor",
      joinedAt: now,
      addedByUid: ownerUid,
    });

    await setDoc(doc(db, "users", editorUid, "groupMemberships", groupId), {
      groupId,
      role: "editor",
      groupName: "Household",
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", groupId, "members", viewerUid), {
      uid: viewerUid,
      role: "viewer",
      joinedAt: now,
      addedByUid: ownerUid,
    });

    await setDoc(doc(db, "users", viewerUid, "groupMemberships", groupId), {
      groupId,
      role: "viewer",
      groupName: "Household",
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", groupId, "budgets", monthId), {
      monthId,
      totalIncomeCents: 500000,
      currencyCode: "USD",
      notes: null,
      createdByUid: ownerUid,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", groupId, "budgets", monthId, "categories", categoryId), {
      name: "Groceries",
      plannedAmountCents: 75000,
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", "group002"), {
      name: "Other",
      ownerUid: "owner_user_002",
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", "group002", "members", "owner_user_002"), {
      uid: "owner_user_002",
      role: "owner",
      joinedAt: now,
      addedByUid: "owner_user_002",
    });

    // Seed previous month budget for history verification
    await setDoc(doc(db, "budgetGroups", groupId, "budgets", "2026-11"), {
      monthId: "2026-11",
      totalIncomeCents: 480000,
      currencyCode: "USD",
      notes: "Previous month",
      createdByUid: ownerUid,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", "shared001"), {
      name: "Shared Family",
      ownerUid,
      kind: "shared",
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", "shared001", "members", ownerUid), {
      uid: ownerUid,
      role: "owner",
      joinedAt: now,
      addedByUid: ownerUid,
    });

    await setDoc(doc(db, "users", ownerUid, "groupMemberships", "shared001"), {
      groupId: "shared001",
      role: "owner",
      groupName: "Shared Family",
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", "personal001"), {
      name: "Personal Legacy",
      ownerUid,
      kind: "personal",
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", "personal001", "members", ownerUid), {
      uid: ownerUid,
      role: "owner",
      joinedAt: now,
      addedByUid: ownerUid,
    });

    await setDoc(doc(db, "users", ownerUid, "groupMemberships", "personal001"), {
      groupId: "personal001",
      role: "owner",
      groupName: "Personal Legacy",
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "budgetGroups", "shared001", "budgets", monthId), {
      monthId,
      totalIncomeCents: 700000,
      currencyCode: "USD",
      notes: null,
      createdByUid: ownerUid,
      createdAt: now,
      updatedAt: now,
    });
  });
}

await seedData();

const ownerDb = testEnv.authenticatedContext(ownerUid, { email: "owner@example.test", email_verified: true }).firestore();
const editorDb = testEnv.authenticatedContext(editorUid, { email: "editor@example.test", email_verified: true }).firestore();
const viewerDb = testEnv.authenticatedContext(viewerUid, { email: "viewer@example.test", email_verified: true }).firestore();
const outsiderDb = testEnv.authenticatedContext(outsiderUid, { email: "outsider@example.test", email_verified: true }).firestore();
const unverifiedDb = testEnv.authenticatedContext("unverified_user_001", { email: "outsider@example.test", email_verified: false }).firestore();
const unauthDb = testEnv.unauthenticatedContext().firestore();

const tests = [
  {
    name: "Unauthenticated users cannot read private profile",
    fn: () => assertFails(getDoc(doc(unauthDb, "users", ownerUid))),
  },
  {
    name: "User can read own profile",
    fn: () => assertSucceeds(getDoc(doc(ownerDb, "users", ownerUid))),
  },
  {
    name: "User cannot read another profile",
    fn: () => assertFails(getDoc(doc(ownerDb, "users", editorUid))),
  },
  {
    name: "User cannot update another profile",
    fn: () =>
      assertFails(
        updateDoc(doc(ownerDb, "users", editorUid), {
          displayName: "Nope",
          updatedAt: serverTimestamp(),
        })
      ),
  },
  {
    name: "Non-member cannot read group",
    fn: () => assertFails(getDoc(doc(outsiderDb, "budgetGroups", groupId))),
  },
  {
    name: "Viewer can read budget",
    fn: () => assertSucceeds(getDoc(doc(viewerDb, "budgetGroups", groupId, "budgets", monthId))),
  },
  {
    name: "Viewer cannot create budget",
    fn: () =>
      assertFails(
        setDoc(doc(viewerDb, "budgetGroups", groupId, "budgets", "2027-01"), {
          monthId: "2027-01",
          totalIncomeCents: 100000,
          currencyCode: "USD",
          notes: null,
          createdByUid: viewerUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      ),
  },
  {
    name: "Viewer cannot update budget",
    fn: () =>
      assertFails(
        updateDoc(doc(viewerDb, "budgetGroups", groupId, "budgets", monthId), {
          totalIncomeCents: 600000,
          updatedAt: serverTimestamp(),
        })
      ),
  },
  {
    name: "Viewer cannot delete category",
    fn: () => assertFails(deleteDoc(doc(viewerDb, "budgetGroups", groupId, "budgets", monthId, "categories", categoryId))),
  },
  {
    name: "Editor can update budget",
    fn: () =>
      assertSucceeds(
        updateDoc(doc(editorDb, "budgetGroups", groupId, "budgets", monthId), {
          monthId,
          totalIncomeCents: 520000,
          currencyCode: "USD",
          notes: "Adjusted",
          createdByUid: ownerUid,
          createdAt: now,
          updatedAt: serverTimestamp(),
        })
      ),
  },
  {
    name: "Editor cannot modify ownerUid",
    fn: () =>
      assertFails(
        updateDoc(doc(editorDb, "budgetGroups", groupId), {
          name: "Household",
          ownerUid: editorUid,
          createdAt: now,
          updatedAt: serverTimestamp(),
        })
      ),
  },
  {
    name: "Editor cannot create memberships",
    fn: () =>
      assertFails(
        setDoc(doc(editorDb, "budgetGroups", groupId, "members", outsiderUid), {
          uid: outsiderUid,
          role: "viewer",
          joinedAt: serverTimestamp(),
          addedByUid: editorUid,
        })
      ),
  },
  {
    name: "User cannot self-elevate role",
    fn: () =>
      assertFails(
        updateDoc(doc(editorDb, "budgetGroups", groupId, "members", editorUid), {
          role: "owner",
        })
      ),
  },
  {
    name: "User can list own group membership index",
    fn: () => assertSucceeds(getDocs(collection(ownerDb, "users", ownerUid, "groupMemberships"))),
  },
  {
    name: "User cannot read another user's membership index",
    fn: () => assertFails(getDoc(doc(ownerDb, "users", editorUid, "groupMemberships", groupId))),
  },
  {
    name: "User cannot create fraudulent membership index entry",
    fn: () =>
      assertFails(
        setDoc(doc(ownerDb, "users", ownerUid, "groupMemberships", "group_fake"), {
          groupId: "group_fake",
          role: "owner",
          groupName: "Fake Group",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      ),
  },
  {
    name: "Group create requires atomic owner membership bootstrap",
    fn: async () => {
      await assertFails(
        setDoc(doc(ownerDb, "budgetGroups", "group003"), {
          name: "Solo",
          ownerUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      const batch = writeBatch(ownerDb);
      batch.set(doc(ownerDb, "budgetGroups", "group004"), {
        name: "Bootstrap OK",
        ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(ownerDb, "budgetGroups", "group004", "members", ownerUid), {
        uid: ownerUid,
        role: "owner",
        joinedAt: serverTimestamp(),
        addedByUid: ownerUid,
      });
      batch.set(doc(ownerDb, "users", ownerUid, "groupMemberships", "group004"), {
        groupId: "group004",
        role: "owner",
        groupName: "Bootstrap OK",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await assertSucceeds(batch.commit());
    },
  },
  {
    name: "Bootstrap member rule cannot be used on existing group",
    fn: () =>
      assertFails(
        setDoc(doc(ownerDb, "budgetGroups", groupId, "members", outsiderUid), {
          uid: outsiderUid,
          role: "owner",
          joinedAt: serverTimestamp(),
          addedByUid: ownerUid,
        })
      ),
  },
  {
    name: "Owner cannot delete group document (prevents orphaned subcollections)",
    fn: () => assertFails(deleteDoc(doc(ownerDb, "budgetGroups", groupId))),
  },
  {
    name: "Owner cannot delete monthly budget with nested categories",
    fn: () => assertFails(deleteDoc(doc(ownerDb, "budgetGroups", groupId, "budgets", monthId))),
  },
  {
    name: "Money validation rejects negative cents",
    fn: () =>
      assertFails(
        setDoc(doc(editorDb, "budgetGroups", groupId, "budgets", "2027-02"), {
          monthId: "2027-02",
          totalIncomeCents: -1,
          currencyCode: "USD",
          notes: null,
          createdByUid: editorUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      ),
  },
  {
    name: "Budget validation rejects unexpected fields",
    fn: () =>
      assertFails(
        setDoc(doc(editorDb, "budgetGroups", groupId, "budgets", "2027-03"), {
          monthId: "2027-03",
          totalIncomeCents: 100000,
          currencyCode: "USD",
          notes: null,
          createdByUid: editorUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          remainingCents: 0,
        })
      ),
  },
  {
    name: "Owner can create and invitee can read pending invitations",
    fn: async () => {
      const invitationRef = doc(ownerDb, "invitations", "invite001000");
      await assertSucceeds(
        setDoc(invitationRef, {
          groupId: "shared001",
          invitedEmail: "outsider@example.test",
          role: "viewer",
          status: "pending",
          invitedByUid: ownerUid,
          createdAt: serverTimestamp(),
          expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000),
          acceptedAt: null,
        })
      );
      await assertSucceeds(getDoc(doc(outsiderDb, "invitations", "invite001000")));
      await assertFails(getDoc(doc(editorDb, "invitations", "invite001000")));
      await assertFails(getDoc(doc(unverifiedDb, "invitations", "invite001000")));
    },
  },
  {
    name: "Unintended invitee cannot accept invitation",
    fn: async () => {
      await assertFails(
        updateDoc(doc(editorDb, "invitations", "invite001000"), {
          status: "accepted",
          acceptedAt: serverTimestamp(),
        })
      );
    },
  },
  {
    name: "Owner can discover own groups via membership index",
    fn: async () => {
      const snapshots = await assertSucceeds(getDocs(collection(ownerDb, "users", ownerUid, "groupMemberships")));
      if (snapshots.empty) {
        throw new Error("Expected indexed groups for owner.");
      }
    },
  },
  {
    name: "Outsider cannot list another user's membership index",
    fn: () => assertFails(getDocs(collection(outsiderDb, "users", ownerUid, "groupMemberships"))),
  },
  {
    name: "Unauthenticated user cannot read budget data",
    fn: () => assertFails(getDoc(doc(unauthDb, "budgetGroups", groupId, "budgets", monthId))),
  },
  {
    name: "User cannot modify own membership index role",
    fn: () =>
      assertFails(
        updateDoc(doc(ownerDb, "users", ownerUid, "groupMemberships", groupId), {
          role: "viewer",
          updatedAt: serverTimestamp(),
        })
      ),
  },
  {
    name: "User cannot delete own membership index entry",
    fn: () =>
      assertFails(
        deleteDoc(doc(ownerDb, "users", ownerUid, "groupMemberships", groupId))
      ),
  },
  {
    name: "Concurrent monthly initialization does not overwrite existing data",
    fn: async () => {
      const ref = doc(ownerDb, "budgetGroups", groupId, "budgets", "2027-06");

      await Promise.all([
        runTransaction(ownerDb, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) {
            transaction.set(ref, {
              monthId: "2027-06",
              totalIncomeCents: 100000,
              currencyCode: "USD",
              notes: null,
              createdByUid: ownerUid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }),
        runTransaction(ownerDb, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) {
            transaction.set(ref, {
              monthId: "2027-06",
              totalIncomeCents: 200000,
              currencyCode: "USD",
              notes: null,
              createdByUid: ownerUid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }),
      ]);

      const snapshot = await assertSucceeds(getDoc(ref));
      if (!snapshot.exists()) {
        throw new Error("Concurrent initialization did not create a monthly budget.");
      }

      const income = snapshot.data().totalIncomeCents;
      if (income !== 100000 && income !== 200000) {
        throw new Error("Concurrent initialization produced an unexpected income value.");
      }
    },
  },
  {
    name: "Budget history query retrieves previous month",
    fn: async () => {
      const snapshots = await assertSucceeds(
        getDocs(
          query(
            collection(ownerDb, "budgetGroups", groupId, "budgets"),
            where("monthId", "<", monthId)
          )
        )
      );

      if (snapshots.empty || !snapshots.docs.some((snapshot) => snapshot.id === "2026-11")) {
        throw new Error("Previous-month budget was not returned.");
      }
    },
  },
  {
    name: "Intended invitee can accept and unintended invitee cannot revoke",
    fn: async () => {
      await assertSucceeds(
        updateDoc(doc(outsiderDb, "invitations", "invite001000"), {
          status: "accepted",
          acceptedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(editorDb, "invitations", "invite001000"), {
          status: "revoked",
          acceptedAt: null,
        })
      );
    },
  },
  {
    name: "Atomic invitation acceptance works and cannot elevate role",
    fn: async () => {
      await assertSucceeds(setDoc(doc(ownerDb, "invitations", "invite005000"), {
        groupId: "shared001",
        invitedEmail: "outsider@example.test",
        role: "viewer",
        status: "pending",
        invitedByUid: ownerUid,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000),
        acceptedAt: null,
      }));

      const batch = writeBatch(outsiderDb);
      batch.update(doc(outsiderDb, "invitations", "invite005000"), {
        status: "accepted",
        acceptedAt: serverTimestamp(),
      });
      batch.set(doc(outsiderDb, "budgetGroups", "shared001", "members", outsiderUid), {
        uid: outsiderUid,
        role: "viewer",
        joinedAt: serverTimestamp(),
        addedByUid: ownerUid,
        invitationId: "invite005000",
      });
      batch.set(doc(outsiderDb, "users", outsiderUid, "groupMemberships", "shared001"), {
        groupId: "shared001",
        role: "viewer",
        groupName: "Shared Family",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await assertSucceeds(batch.commit());

      await assertSucceeds(getDoc(doc(outsiderDb, "budgetGroups", "shared001", "budgets", monthId)));

      await assertSucceeds(setDoc(doc(ownerDb, "invitations", "invite002000"), {
        groupId: "shared001",
        invitedEmail: "outsider@example.test",
        role: "viewer",
        status: "pending",
        invitedByUid: ownerUid,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000),
        acceptedAt: null,
      }));

      const elevationBatch = writeBatch(outsiderDb);
      elevationBatch.update(doc(outsiderDb, "invitations", "invite002000"), {
        status: "accepted",
        acceptedAt: serverTimestamp(),
      });
      elevationBatch.set(doc(outsiderDb, "budgetGroups", "shared001", "members", outsiderUid), {
        uid: outsiderUid,
        role: "owner",
        joinedAt: serverTimestamp(),
        addedByUid: ownerUid,
        invitationId: "invite002000",
      });
      elevationBatch.set(doc(outsiderDb, "users", outsiderUid, "groupMemberships", "shared001"), {
        groupId: "shared001",
        role: "owner",
        groupName: "Shared Family",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await assertFails(elevationBatch.commit());
    },
  },
  {
    name: "Unverified matching email cannot accept invitation",
    fn: async () => {
      await assertSucceeds(setDoc(doc(ownerDb, "invitations", "invite007000"), {
        groupId: "shared001",
        invitedEmail: "outsider@example.test",
        role: "viewer",
        status: "pending",
        invitedByUid: ownerUid,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000),
        acceptedAt: null,
      }));
      const batch = writeBatch(unverifiedDb);
      batch.update(doc(unverifiedDb, "invitations", "invite007000"), {
        status: "accepted",
        acceptedAt: serverTimestamp(),
      });
      batch.set(doc(unverifiedDb, "budgetGroups", "shared001", "members", "unverified_user_001"), {
        uid: "unverified_user_001",
        role: "viewer",
        joinedAt: serverTimestamp(),
        addedByUid: ownerUid,
        invitationId: "invite007000",
      });
      batch.set(doc(unverifiedDb, "users", "unverified_user_001", "groupMemberships", "shared001"), {
        groupId: "shared001",
        role: "viewer",
        groupName: "Shared Family",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await assertFails(batch.commit());
    },
  },
  {
    name: "Personal and kindless legacy groups cannot receive invitations",
    fn: async () => {
      await assertFails(setDoc(doc(ownerDb, "invitations", "invite003000"), {
        groupId: "personal001",
        invitedEmail: "editor@example.test",
        role: "viewer",
        status: "pending",
        invitedByUid: ownerUid,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000),
        acceptedAt: null,
      }));
      await assertFails(setDoc(doc(ownerDb, "invitations", "invite004000"), {
        groupId,
        invitedEmail: "editor@example.test",
        role: "viewer",
        status: "pending",
        invitedByUid: ownerUid,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000),
        acceptedAt: null,
      }));
    },
  },
  {
    name: "Unauthorized users cannot list other invitations",
    fn: async () => {
      await assertSucceeds(getDocs(query(
        collection(outsiderDb, "invitations"),
        where("invitedEmail", "==", "outsider@example.test")
      )));
      await assertSucceeds(getDocs(query(
        collection(ownerDb, "invitations"),
        where("invitedByUid", "==", ownerUid)
      )));
      await assertFails(getDocs(query(
        collection(editorDb, "invitations"),
        where("invitedEmail", "==", "outsider@example.test")
      )));
    },
  },
  {
    name: "Legacy personal budget remains compatible without kind or revision",
    fn: async () => {
      await assertSucceeds(getDoc(doc(ownerDb, "budgetGroups", groupId, "budgets", monthId)));
      await assertSucceeds(updateDoc(doc(editorDb, "budgetGroups", groupId, "budgets", monthId), {
        monthId,
        totalIncomeCents: 530000,
        currencyCode: "USD",
        notes: "Legacy-compatible update",
        createdByUid: ownerUid,
        createdAt: now,
        updatedAt: serverTimestamp(),
      }));
    },
  },
  {
    name: "Viewer cannot update category financial data",
    fn: async () => {
      await assertFails(updateDoc(doc(viewerDb, "budgetGroups", groupId, "budgets", monthId, "categories", categoryId), {
        name: "Unauthorized",
        plannedAmountCents: 999999,
        sortOrder: 1,
        createdAt: now,
        updatedAt: serverTimestamp(),
      }));
    },
  },
  {
    name: "Removed shared member loses financial access",
    fn: async () => {
      const removalBatch = writeBatch(ownerDb);
      removalBatch.delete(doc(ownerDb, "budgetGroups", "shared001", "members", outsiderUid));
      removalBatch.delete(doc(ownerDb, "users", outsiderUid, "groupMemberships", "shared001"));
      await assertSucceeds(removalBatch.commit());
      await assertFails(getDoc(doc(outsiderDb, "budgetGroups", "shared001", "budgets", monthId)));
    },
  },
  {
    name: "Standalone invitation acceptance is allowed for verified matching invitee",
    fn: async () => {
      await assertSucceeds(setDoc(doc(ownerDb, "invitations", "invite006000"), {
        groupId: "shared001",
        invitedEmail: "outsider@example.test",
        role: "viewer",
        status: "pending",
        invitedByUid: ownerUid,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000),
        acceptedAt: null,
      }));
      await assertSucceeds(updateDoc(doc(outsiderDb, "invitations", "invite006000"), {
        status: "accepted",
        acceptedAt: serverTimestamp(),
      }));
    },
  },
  {
    name: "Matching invitee can decline and unintended invitee cannot revoke",
    fn: async () => {
      await assertSucceeds(setDoc(doc(ownerDb, "invitations", "invite008000"), {
        groupId: "shared001",
        invitedEmail: "outsider@example.test",
        role: "viewer",
        status: "pending",
        invitedByUid: ownerUid,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000),
        acceptedAt: null,
      }));
      await assertSucceeds(updateDoc(doc(outsiderDb, "invitations", "invite008000"), {
        status: "revoked",
        acceptedAt: null,
      }));
      await assertFails(updateDoc(doc(editorDb, "invitations", "invite008000"), {
        status: "revoked",
        acceptedAt: null,
      }));
    },
  },
  {
    name: "Registration profile creation remains compatible",
    fn: async () => {
      const uid = "registration_user_001";
      const db = testEnv.authenticatedContext(uid, { email: "registration@example.test", email_verified: true }).firestore();
      await assertSucceeds(setDoc(doc(db, "users", uid), {
        displayName: "New User",
        email: "registration@example.test",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
      await assertFails(setDoc(doc(db, "users", "another_user_001"), {
        displayName: "Another",
        email: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
    },
  },
  {
    name: "Unverified account page-load outgoing invitation query succeeds",
    fn: () => assertSucceeds(getDocs(query(
      collection(unverifiedDb, "invitations"),
      where("invitedByUid", "==", "unverified_user_001"),
      where("status", "==", "pending")
    ))),
  },
  {
    name: "Unverified account cannot run incoming invitee collection query",
    fn: () => assertFails(getDocs(query(
      collection(unverifiedDb, "invitations"),
      where("invitedEmail", "==", "outsider@example.test"),
      where("status", "==", "pending")
    ))),
  },
  {
    name: "Verified invitee incoming collection query succeeds",
    fn: () => assertSucceeds(getDocs(query(
      collection(outsiderDb, "invitations"),
      where("invitedEmail", "==", "outsider@example.test"),
      where("status", "==", "pending")
    ))),
  },
  {
    name: "Unverified user can create and discover own shared group",
    fn: async () => {
      const uid = "unverified_user_001";
      const sharedId = "shared999";
      const batch = writeBatch(unverifiedDb);
      batch.set(doc(unverifiedDb, "budgetGroups", sharedId), {
        name: "Unverified Owner Group",
        ownerUid: uid,
        kind: "shared",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(unverifiedDb, "budgetGroups", sharedId, "members", uid), {
        uid,
        role: "owner",
        joinedAt: serverTimestamp(),
        addedByUid: uid,
      });
      batch.set(doc(unverifiedDb, "users", uid, "groupMemberships", sharedId), {
        groupId: sharedId,
        role: "owner",
        groupName: "Unverified Owner Group",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await assertSucceeds(batch.commit());
      await assertSucceeds(getDocs(collection(unverifiedDb, "users", uid, "groupMemberships")));
    },
  },
  {
    name: "Invitee cannot read group before acceptance, then atomic acceptance grants access",
    fn: async () => {
      await assertSucceeds(setDoc(doc(ownerDb, "invitations", "invite009000"), {
        groupId: "shared001",
        groupName: "Shared Family",
        invitedEmail: "outsider@example.test",
        role: "editor",
        status: "pending",
        invitedByUid: ownerUid,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000),
        acceptedAt: null,
      }));

      await assertFails(getDoc(doc(outsiderDb, "budgetGroups", "shared001")));

      const batch = writeBatch(outsiderDb);
      batch.update(doc(outsiderDb, "invitations", "invite009000"), {
        status: "accepted",
        acceptedAt: serverTimestamp(),
      });
      batch.set(doc(outsiderDb, "budgetGroups", "shared001", "members", outsiderUid), {
        uid: outsiderUid,
        role: "editor",
        joinedAt: serverTimestamp(),
        addedByUid: ownerUid,
        invitationId: "invite009000",
        displayName: "Second Account",
      });
      batch.set(doc(outsiderDb, "users", outsiderUid, "groupMemberships", "shared001"), {
        groupId: "shared001",
        role: "editor",
        groupName: "Shared Family",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await assertSucceeds(batch.commit());
      await assertSucceeds(getDoc(doc(outsiderDb, "budgetGroups", "shared001")));
      await assertSucceeds(getDoc(doc(outsiderDb, "budgetGroups", "shared001", "budgets", monthId)));
    },
  },
  {
    name: "Direct client access to bank items is denied",
    fn: () => assertFails(getDoc(doc(ownerDb, "bankItems", "item_1"))),
  },
  {
    name: "Direct client access to bank secrets is denied",
    fn: () => assertFails(getDoc(doc(ownerDb, "bankItemSecrets", "item_1"))),
  },
  {
    name: "Direct client access to bank accounts and transactions is denied",
    fn: async () => {
      await assertFails(getDoc(doc(ownerDb, "bankItems", "item_1", "accounts", "account_1")));
      await assertFails(getDoc(doc(ownerDb, "bankItems", "item_1", "transactions", "transaction_1")));
    },
  },
];

let passed = 0;
let failed = 0;

for (const test of tests) {
  try {
    await test.fn();
    passed += 1;
    console.log(`PASS: ${test.name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL: ${test.name}`);
    console.error(error);
  }
}

await testEnv.cleanup();

console.log(`\nSummary: ${passed} passed, ${failed} failed`);

if (failed > 0) {
  process.exit(1);
}
