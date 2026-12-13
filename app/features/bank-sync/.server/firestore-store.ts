import type { Firestore } from "firebase-admin/firestore";

import type {
  BankAccount,
  BankTransaction,
  BankConnectionStatus,
} from "../types";
import type {
  BankSyncStore,
  BankItemUpdate,
  StoredBankItem,
  SyncBatch,
} from "./store";

interface StoredBankItemDocument {
  itemId: string;
  userId: string;
  institutionName: string;
  status: BankConnectionStatus;
  statusMessage: string | null;
  cursor: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
}

interface StoredBankSecretDocument {
  accessToken: string;
}

export class FirestoreBankSyncStore implements BankSyncStore {
  constructor(private readonly db: Firestore) {}

  private itemRef(itemId: string) {
    return this.db.collection("bankItems").doc(itemId);
  }

  private secretRef(itemId: string) {
    return this.db.collection("bankItemSecrets").doc(itemId);
  }

  private tombstoneRef(itemId: string) {
    return this.db.collection("bankDeletedItems").doc(itemId);
  }

  private accountsRef(itemId: string) {
    return this.itemRef(itemId).collection("accounts");
  }

  private transactionsRef(itemId: string) {
    return this.itemRef(itemId).collection("transactions");
  }

  async saveItem(item: StoredBankItem): Promise<void> {
    await this.db.runTransaction(async (transaction) => {
      const tombstone = await transaction.get(this.tombstoneRef(item.itemId));
      if (tombstone.exists) {
        throw new Error(`Bank item ${item.itemId} was deleted and cannot be recreated.`);
      }

      const itemDocument: StoredBankItemDocument = {
        itemId: item.itemId,
        userId: item.userId,
        institutionName: item.institutionName,
        status: item.status,
        statusMessage: item.statusMessage,
        cursor: item.cursor,
        lastSyncedAt: item.lastSyncedAt,
        createdAt: item.createdAt,
      };
      const secretDocument: StoredBankSecretDocument = {
        accessToken: item.accessToken,
      };

      transaction.set(this.itemRef(item.itemId), itemDocument, { merge: false });
      transaction.set(this.secretRef(item.itemId), secretDocument, { merge: false });
    });
  }

  async getItem(itemId: string): Promise<StoredBankItem | null> {
    const [itemSnapshot, secretSnapshot, tombstoneSnapshot] = await Promise.all([
      this.itemRef(itemId).get(),
      this.secretRef(itemId).get(),
      this.tombstoneRef(itemId).get(),
    ]);

    if (tombstoneSnapshot.exists || !itemSnapshot.exists) {
      return null;
    }

    const item = itemSnapshot.data() as StoredBankItemDocument;
    const secret = secretSnapshot.data() as StoredBankSecretDocument | undefined;
    if (!secret?.accessToken) {
      throw new Error(`Missing server credential for bank item ${itemId}.`);
    }

    return {
      ...item,
      accessToken: secret.accessToken,
    };
  }

  async listItems(userId: string): Promise<StoredBankItem[]> {
    const snapshots = await this.db
      .collection("bankItems")
      .where("userId", "==", userId)
      .get();

    const items = await Promise.all(
      snapshots.docs.map(async (snapshot) => {
        const tombstone = await this.tombstoneRef(snapshot.id).get();
        if (tombstone.exists) return null;
        const secret = await this.secretRef(snapshot.id).get();
        const secretData = secret.data() as StoredBankSecretDocument | undefined;
        if (!secretData?.accessToken) {
          throw new Error(`Missing server credential for bank item ${snapshot.id}.`);
        }
        return {
          ...(snapshot.data() as StoredBankItemDocument),
          accessToken: secretData.accessToken,
        } satisfies StoredBankItem;
      })
    );

    return items
      .filter((item): item is StoredBankItem => item !== null)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async updateItem(itemId: string, update: BankItemUpdate): Promise<void> {
    await this.db.runTransaction(async (transaction) => {
      const [itemSnapshot, tombstoneSnapshot] = await Promise.all([
        transaction.get(this.itemRef(itemId)),
        transaction.get(this.tombstoneRef(itemId)),
      ]);

      if (tombstoneSnapshot.exists || !itemSnapshot.exists) {
        throw new Error(`Bank item ${itemId} does not exist.`);
      }

      transaction.update(this.itemRef(itemId), {
        ...(update.status !== undefined ? { status: update.status } : {}),
        ...(update.statusMessage !== undefined
          ? { statusMessage: update.statusMessage }
          : {}),
        ...(update.lastSyncedAt !== undefined
          ? { lastSyncedAt: update.lastSyncedAt }
          : {}),
      });
    });
  }

  async deleteItem(itemId: string): Promise<void> {
    await this.db.runTransaction(async (transaction) => {
      const tombstoneSnapshot = await transaction.get(this.tombstoneRef(itemId));
      if (tombstoneSnapshot.exists) {
        return;
      }

      transaction.set(this.tombstoneRef(itemId), {
        deletedAt: new Date().toISOString(),
      });
      transaction.delete(this.secretRef(itemId));
      transaction.delete(this.itemRef(itemId));
    });

    const [accountSnapshots, transactionSnapshots] = await Promise.all([
      this.accountsRef(itemId).get(),
      this.transactionsRef(itemId).get(),
    ]);

    const docs = [
      ...accountSnapshots.docs,
      ...transactionSnapshots.docs,
    ];

    for (let offset = 0; offset < docs.length; offset += 450) {
      const batch = this.db.batch();
      for (const snapshot of docs.slice(offset, offset + 450)) {
        batch.delete(snapshot.ref);
      }
      await batch.commit();
    }
  }

  async deleteAccount(itemId: string, accountId: string): Promise<void> {
    await this.db.runTransaction(async (transaction) => {
      const [itemSnapshot, tombstoneSnapshot] = await Promise.all([
        transaction.get(this.itemRef(itemId)),
        transaction.get(this.tombstoneRef(itemId)),
      ]);
      if (tombstoneSnapshot.exists || !itemSnapshot.exists) {
        return;
      }

      transaction.delete(this.accountsRef(itemId).doc(accountId));
      const transactionsSnapshot = await transaction.get(
        this.transactionsRef(itemId).where("accountId", "==", accountId)
      );
      for (const transactionSnapshot of transactionsSnapshot.docs) {
        transaction.delete(transactionSnapshot.ref);
      }
    });
  }

  async applySync(itemId: string, batch: SyncBatch): Promise<void> {
    await this.db.runTransaction(async (transaction) => {
      const [itemSnapshot, tombstoneSnapshot] = await Promise.all([
        transaction.get(this.itemRef(itemId)),
        transaction.get(this.tombstoneRef(itemId)),
      ]);

      if (tombstoneSnapshot.exists || !itemSnapshot.exists) {
        throw new Error(`Bank item ${itemId} does not exist.`);
      }

      const item = itemSnapshot.data() as StoredBankItemDocument;
      if (item.cursor !== batch.previousCursor) {
        throw new Error(`Bank item ${itemId} changed concurrently.`);
      }

      transaction.update(this.itemRef(itemId), {
        cursor: batch.nextCursor,
        lastSyncedAt: batch.syncedAt,
      });

      for (const account of batch.accounts) {
        transaction.set(this.accountsRef(itemId).doc(account.id), account);
      }

      for (const transactionItem of [...batch.added, ...batch.modified]) {
        transaction.set(this.transactionsRef(itemId).doc(transactionItem.id), transactionItem);
      }

      for (const removedId of batch.removedIds) {
        transaction.delete(this.transactionsRef(itemId).doc(removedId));
      }
    });
  }

  async listAccounts(itemId: string): Promise<BankAccount[]> {
    const tombstone = await this.tombstoneRef(itemId).get();
    if (tombstone.exists) return [];

    const snapshots = await this.accountsRef(itemId).get();
    return snapshots.docs
      .map((snapshot) => snapshot.data() as BankAccount)
      .sort((a, b) => a.id.localeCompare(b.id));
  }

  async listTransactions(userId: string, limit: number): Promise<BankTransaction[]> {
    const itemSnapshots = await this.db
      .collection("bankItems")
      .where("userId", "==", userId)
      .get();

    const transactions: BankTransaction[] = [];
    for (const itemSnapshot of itemSnapshots.docs) {
      const tombstone = await this.tombstoneRef(itemSnapshot.id).get();
      if (tombstone.exists) continue;

      const transactionSnapshots = await this.transactionsRef(itemSnapshot.id).get();
      transactions.push(
        ...transactionSnapshots.docs.map(
          (snapshot) => snapshot.data() as BankTransaction
        )
      );
    }

    return transactions
      .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
      .slice(0, limit);
  }
}
