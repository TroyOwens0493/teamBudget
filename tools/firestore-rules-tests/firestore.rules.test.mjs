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
  });
}

await seedData();

const ownerDb = testEnv.authenticatedContext(ownerUid).firestore();
const editorDb = testEnv.authenticatedContext(editorUid).firestore();
const viewerDb = testEnv.authenticatedContext(viewerUid).firestore();
const outsiderDb = testEnv.authenticatedContext(outsiderUid).firestore();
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
    name: "Invitations are inaccessible",
    fn: async () => {
      await assertFails(getDoc(doc(ownerDb, "invitations", "invite001000")));
      await assertFails(
        setDoc(doc(ownerDb, "invitations", "invite001000"), {
          groupId,
          invitedEmail: "new@example.test",
          role: "viewer",
          status: "pending",
          invitedByUid: ownerUid,
          createdAt: serverTimestamp(),
          expiresAt: serverTimestamp(),
          acceptedAt: null,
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
