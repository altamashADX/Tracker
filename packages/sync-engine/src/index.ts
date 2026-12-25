import type { TrackerSnapshotData } from "@tracker/domain";
import { computeSha256Hex } from "@tracker/database";

export type SyncStatus =
  | "local_only"
  | "offline"
  | "idle"
  | "syncing"
  | "synced"
  | "conflict"
  | "revoked"
  | "error";

export interface SyncDevice {
  deviceId: string;
  deviceName: string;
  lastSeenAt: string;
  revokedAt: string | null;
}

export interface RemoteSnapshotRecord {
  revision: number;
  checksumSha256: string;
  payload: TrackerSnapshotData;
  updatedByDevice: string;
  updatedAt: string;
}

export interface PushSnapshotResponse {
  ok: boolean;
  reason?: "unauthenticated" | "device_revoked" | "conflict";
  revision?: number;
  updatedAt?: string;
  serverRevision?: number;
  serverChecksum?: string;
  serverPayload?: TrackerSnapshotData;
  serverUpdatedAt?: string;
  serverUpdatedByDevice?: string;
}

export interface SyncTransport {
  pullSnapshot(): Promise<RemoteSnapshotRecord | null>;
  pushSnapshot(input: {
    expectedRevision: number;
    checksumSha256: string;
    payload: TrackerSnapshotData;
    deviceId: string;
    deviceName: string;
  }): Promise<PushSnapshotResponse>;
  listDevices(): Promise<SyncDevice[]>;
  revokeDevice(deviceId: string): Promise<void>;
}

export interface SyncMetadata {
  deviceId: string;
  deviceName: string;
  lastSyncedRevision: number;
  lastSyncedChecksum: string | null;
  lastSyncedAt: string | null;
}

export interface SyncConflict {
  localSnapshot: TrackerSnapshotData;
  localChecksum: string;
  remoteRecord: RemoteSnapshotRecord;
  detectedAt: string;
}

export interface SyncCycleResult {
  status: SyncStatus;
  meta: SyncMetadata;
  pulledSnapshot?: TrackerSnapshotData;
  conflict?: SyncConflict;
  message?: string;
}

/**
 * Deterministic optimistic-concurrency sync coordinator.
 * Guarantees:
 * - Zero network requests when syncEnabled=false (AT-025).
 * - Never silently overwrites divergent changes between devices (AT-026).
 * - Stops immediately if device was revoked (AT-027).
 */
function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const v = record[key];
      if (v !== undefined) {
        sorted[key] = canonicalize(v);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalJsonStringify(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

export async function computeCanonicalSnapshotChecksum(
  snapshot: TrackerSnapshotData,
): Promise<string> {
  return computeSha256Hex(canonicalJsonStringify(snapshot));
}

export async function runSyncCycle(input: {
  syncEnabled: boolean;
  online: boolean;
  transport: SyncTransport;
  localSnapshot: TrackerSnapshotData;
  meta: SyncMetadata;
}): Promise<SyncCycleResult> {
  if (!input.syncEnabled) {
    return { status: "local_only", meta: input.meta, message: "Sync disabled by user." };
  }
  if (!input.online) {
    return { status: "offline", meta: input.meta, message: "Offline — changes saved locally in IndexedDB." };
  }

  const localChecksum = await computeCanonicalSnapshotChecksum(input.localSnapshot);
  const localDirty =
    input.meta.lastSyncedChecksum === null || localChecksum !== input.meta.lastSyncedChecksum;

  const remote = await input.transport.pullSnapshot();

  // First time syncing with empty cloud workspace -> push local up as revision 1
  if (!remote) {
    const pushRes = await input.transport.pushSnapshot({
      expectedRevision: 0,
      checksumSha256: localChecksum,
      payload: input.localSnapshot,
      deviceId: input.meta.deviceId,
      deviceName: input.meta.deviceName,
    });
    if (pushRes.ok && pushRes.revision !== undefined) {
      return {
        status: "synced",
        meta: {
          ...input.meta,
          lastSyncedRevision: pushRes.revision,
          lastSyncedChecksum: localChecksum,
          lastSyncedAt: pushRes.updatedAt ?? new Date().toISOString(),
        },
      };
    }
    if (pushRes.reason === "device_revoked") {
      return { status: "revoked", meta: input.meta, message: "This device was revoked. Re-enable or sign out." };
    }
    if (pushRes.reason === "conflict" && pushRes.serverPayload && pushRes.serverChecksum !== undefined) {
      return {
        status: "conflict",
        meta: input.meta,
        conflict: {
          localSnapshot: input.localSnapshot,
          localChecksum,
          remoteRecord: {
            revision: pushRes.serverRevision ?? 1,
            checksumSha256: pushRes.serverChecksum,
            payload: pushRes.serverPayload,
            updatedByDevice: pushRes.serverUpdatedByDevice ?? "unknown",
            updatedAt: pushRes.serverUpdatedAt ?? new Date().toISOString(),
          },
          detectedAt: new Date().toISOString(),
        },
      };
    }
    return { status: "error", meta: input.meta, message: `Sync failed (${pushRes.reason ?? "unknown"}).` };
  }

  // Exact content match -> already synced
  if (remote.checksumSha256 === localChecksum) {
    return {
      status: "synced",
      meta: {
        ...input.meta,
        lastSyncedRevision: remote.revision,
        lastSyncedChecksum: remote.checksumSha256,
        lastSyncedAt: new Date().toISOString(),
      },
    };
  }

  const remoteChanged = remote.revision !== input.meta.lastSyncedRevision;

  // Fresh device linking to existing cloud workspace (never synced yet): pull cloud safely
  if (input.meta.lastSyncedRevision === 0 && input.meta.lastSyncedChecksum === null) {
    const hasLocalUserData =
      input.localSnapshot.tasks.length > 0 ||
      input.localSnapshot.notes.length > 0 ||
      input.localSnapshot.commitments.length > 0;
    if (!hasLocalUserData) {
      return {
        status: "synced",
        pulledSnapshot: remote.payload,
        meta: {
          ...input.meta,
          lastSyncedRevision: remote.revision,
          lastSyncedChecksum: remote.checksumSha256,
          lastSyncedAt: new Date().toISOString(),
        },
        message: `Loaded cloud workspace (rev ${remote.revision}).`,
      };
    }
    // Both fresh device AND cloud contain real items -> surface conflict instead of silent overwrite!
    return {
      status: "conflict",
      meta: input.meta,
      conflict: {
        localSnapshot: input.localSnapshot,
        localChecksum,
        remoteRecord: remote,
        detectedAt: new Date().toISOString(),
      },
      message: "Both this device and your cloud account have data. Choose which copy to keep.",
    };
  }

  // Remote changed and local clean -> fast-forward pull
  if (remoteChanged && !localDirty) {
    return {
      status: "synced",
      pulledSnapshot: remote.payload,
      meta: {
        ...input.meta,
        lastSyncedRevision: remote.revision,
        lastSyncedChecksum: remote.checksumSha256,
        lastSyncedAt: new Date().toISOString(),
      },
      message: `Synced updates from cloud (rev ${remote.revision}).`,
    };
  }

  // Both changed -> surface explicit conflict (AT-026)
  if (remoteChanged && localDirty) {
    return {
      status: "conflict",
      meta: input.meta,
      conflict: {
        localSnapshot: input.localSnapshot,
        localChecksum,
        remoteRecord: remote,
        detectedAt: new Date().toISOString(),
      },
      message: "Conflict detected: both this device and another device made changes.",
    };
  }

  // Only local dirty -> atomic push expecting lastSyncedRevision
  const pushRes = await input.transport.pushSnapshot({
    expectedRevision: input.meta.lastSyncedRevision,
    checksumSha256: localChecksum,
    payload: input.localSnapshot,
    deviceId: input.meta.deviceId,
    deviceName: input.meta.deviceName,
  });

  if (pushRes.ok && pushRes.revision !== undefined) {
    return {
      status: "synced",
      meta: {
        ...input.meta,
        lastSyncedRevision: pushRes.revision,
        lastSyncedChecksum: localChecksum,
        lastSyncedAt: pushRes.updatedAt ?? new Date().toISOString(),
      },
    };
  }

  if (pushRes.reason === "device_revoked") {
    return { status: "revoked", meta: input.meta, message: "This device has been revoked." };
  }

  if (pushRes.reason === "conflict" && pushRes.serverPayload && pushRes.serverChecksum !== undefined) {
    return {
      status: "conflict",
      meta: input.meta,
      conflict: {
        localSnapshot: input.localSnapshot,
        localChecksum,
        remoteRecord: {
          revision: pushRes.serverRevision ?? remote.revision + 1,
          checksumSha256: pushRes.serverChecksum,
          payload: pushRes.serverPayload,
          updatedByDevice: pushRes.serverUpdatedByDevice ?? "unknown",
          updatedAt: pushRes.serverUpdatedAt ?? new Date().toISOString(),
        },
        detectedAt: new Date().toISOString(),
      },
      message: "Another device synced just before this update.",
    };
  }

  return { status: "error", meta: input.meta, message: `Sync error (${pushRes.reason ?? "unknown"}).` };
}

export async function resolveConflictKeepLocal(
  transport: SyncTransport,
  conflict: SyncConflict,
  meta: SyncMetadata,
): Promise<SyncCycleResult> {
  const res = await transport.pushSnapshot({
    expectedRevision: conflict.remoteRecord.revision,
    checksumSha256: conflict.localChecksum,
    payload: conflict.localSnapshot,
    deviceId: meta.deviceId,
    deviceName: meta.deviceName,
  });
  if (res.ok && res.revision !== undefined) {
    return {
      status: "synced",
      meta: {
        ...meta,
        lastSyncedRevision: res.revision,
        lastSyncedChecksum: conflict.localChecksum,
        lastSyncedAt: res.updatedAt ?? new Date().toISOString(),
      },
      message: "Kept local version and updated cloud.",
    };
  }
  return {
    status: res.reason === "device_revoked" ? "revoked" : "error",
    meta,
    message: `Could not push local resolution (${res.reason ?? "unknown"}).`,
  };
}

export function resolveConflictUseRemote(
  conflict: SyncConflict,
  meta: SyncMetadata,
): SyncCycleResult {
  return {
    status: "synced",
    pulledSnapshot: conflict.remoteRecord.payload,
    meta: {
      ...meta,
      lastSyncedRevision: conflict.remoteRecord.revision,
      lastSyncedChecksum: conflict.remoteRecord.checksumSha256,
      lastSyncedAt: new Date().toISOString(),
    },
    message: "Replaced local copy with cloud workspace.",
  };
}
