import { TrackerError, type StorageStats, type TrackerSnapshotData } from "@tracker/domain";
import { computeRecordCounts, createEmptySnapshot } from "./backup.js";
import { MemoryStore } from "./memory-store.js";

const DB_NAME = "tracker_local_v1";
const DB_VERSION = 1;
const STORE_NAME = "state";
const SNAPSHOT_KEY = "snapshot_v1";
const OUTBOX_KEY = "outbox_v1";

/**
 * Browser durable storage adapter backed by IndexedDB.
 * Exposes storage usage, quota estimates, and clear eviction/quota warnings per PRD Section 11.3.
 */
export class IndexedDbStore extends MemoryStore {
  public override readonly adapterName = "indexeddb" as const;
  private db: IDBDatabase | null = null;
  private persistTimer: number | null = null;
  private inTransaction = false;

  private openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new TrackerError("STORAGE_ERROR", "IndexedDB is unavailable in this runtime."));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () =>
        reject(new TrackerError("STORAGE_ERROR", "Failed to open IndexedDB.", req.error));
    });
  }

  private readKey<T>(db: IDBDatabase, key: string): Promise<T | undefined> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  }

  private writeSnapshotImmediate(): Promise<void> {
    const db = this.db;
    if (!db) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(this.data, SNAPSHOT_KEY);
      store.put(this.outbox, OUTBOX_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        const errName = tx.error?.name ?? "";
        if (errName === "QuotaExceededError") {
          reject(
            new TrackerError(
              "STORAGE_LOW",
              "Browser storage quota reached. Export a backup and clear old data.",
              tx.error,
            ),
          );
          return;
        }
        reject(new TrackerError("STORAGE_ERROR", "Failed to persist state to IndexedDB.", tx.error));
      };
    });
  }

  override async init(): Promise<void> {
    this.db = await this.openDatabase();
    const loaded = await this.readKey<TrackerSnapshotData>(this.db, SNAPSHOT_KEY);
    if (loaded) {
      const base = createEmptySnapshot();
      this.data = { ...base, ...loaded, profile: loaded.profile ?? base.profile };
    }
    const loadedOutbox = await this.readKey<typeof this.outbox>(this.db, OUTBOX_KEY);
    if (loadedOutbox) {
      this.outbox = loadedOutbox;
    }
    await this.writeSnapshotImmediate();
  }

  override async close(): Promise<void> {
    if (this.persistTimer !== null) {
      window.clearTimeout(this.persistTimer);
      this.persistTimer = null;
      await this.writeSnapshotImmediate();
    }
    this.db?.close();
    this.db = null;
  }

  protected override async afterMutate(): Promise<void> {
    if (this.inTransaction) return;
    await this.writeSnapshotImmediate();
  }

  override async transaction<T>(fn: () => Promise<T>): Promise<T> {
    const backup = structuredClone(this.data);
    const outboxBackup = structuredClone(this.outbox);
    this.inTransaction = true;
    try {
      const res = await fn();
      await this.writeSnapshotImmediate();
      return res;
    } catch (err) {
      this.data = backup;
      this.outbox = outboxBackup;
      throw err;
    } finally {
      this.inTransaction = false;
    }
  }

  override async getStorageStats(lastBackupAt: string | null = null): Promise<StorageStats> {
    const encoded = new TextEncoder().encode(JSON.stringify(this.data)).byteLength;
    let quotaBytes: number | null = null;
    const warnings: string[] = [
      "Browser IndexedDB may be cleared by OS/browser eviction policies. Keep periodic JSON backups.",
    ];

    if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        quotaBytes = estimate.quota ?? null;
        if (estimate.quota && estimate.usage && estimate.usage / estimate.quota > 0.85) {
          warnings.push("Browser storage usage exceeds 85% of estimated quota.");
        }
      } catch {
        // Ignore estimation failure in restricted sandboxes.
      }
    }

    return {
      adapter: "indexeddb",
      estimatedBytes: encoded,
      quotaBytes,
      recordCounts: computeRecordCounts(this.data),
      lastBackupAt,
      warnings,
    };
  }
}
