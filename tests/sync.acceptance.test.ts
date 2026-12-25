import { describe, expect, it, vi } from "vitest";
import { createEmptySnapshot } from "@tracker/database";
import {
  computeCanonicalSnapshotChecksum,
  resolveConflictKeepLocal,
  resolveConflictUseRemote,
  runSyncCycle,
  type RemoteSnapshotRecord,
  type SyncMetadata,
  type SyncTransport,
} from "@tracker/sync-engine";

function makeMeta(overrides: Partial<SyncMetadata> = {}): SyncMetadata {
  return {
    deviceId: "dev_laptop",
    deviceName: "Laptop",
    lastSyncedRevision: 0,
    lastSyncedChecksum: null,
    lastSyncedAt: null,
    ...overrides,
  };
}

function makeFakeServer() {
  let remote: RemoteSnapshotRecord | null = null;
  const revoked = new Set<string>();

  const transport: SyncTransport = {
    async pullSnapshot() {
      return remote ? structuredClone(remote) : null;
    },
    async pushSnapshot(input) {
      if (revoked.has(input.deviceId)) {
        return { ok: false, reason: "device_revoked" };
      }
      if (!remote) {
        remote = {
          revision: 1,
          checksumSha256: input.checksumSha256,
          payload: structuredClone(input.payload),
          updatedByDevice: input.deviceId,
          updatedAt: new Date().toISOString(),
        };
        return { ok: true, revision: 1, updatedAt: remote.updatedAt };
      }
      if (remote.revision !== input.expectedRevision) {
        return {
          ok: false,
          reason: "conflict",
          serverRevision: remote.revision,
          serverChecksum: remote.checksumSha256,
          serverPayload: structuredClone(remote.payload),
          serverUpdatedAt: remote.updatedAt,
          serverUpdatedByDevice: remote.updatedByDevice,
        };
      }
      remote = {
        revision: remote.revision + 1,
        checksumSha256: input.checksumSha256,
        payload: structuredClone(input.payload),
        updatedByDevice: input.deviceId,
        updatedAt: new Date().toISOString(),
      };
      return { ok: true, revision: remote.revision, updatedAt: remote.updatedAt };
    },
    async listDevices() {
      return [];
    },
    async revokeDevice(id) {
      revoked.add(id);
    },
  };

  return { transport, revoke: (id: string) => revoked.add(id), getRemote: () => remote };
}

describe("Tracker Sync Engine — PRD Acceptance Tests (AT-025..AT-027)", () => {
  it("AT-025: makes zero network calls when sync is disabled or offline", async () => {
    const pull = vi.fn();
    const push = vi.fn();
    const transport: SyncTransport = {
      pullSnapshot: pull,
      pushSnapshot: push,
      listDevices: vi.fn(async () => []),
      revokeDevice: vi.fn(async () => {}),
    };
    const snap = createEmptySnapshot();

    const disabled = await runSyncCycle({
      syncEnabled: false,
      online: true,
      transport,
      localSnapshot: snap,
      meta: makeMeta(),
    });
    expect(disabled.status).toBe("local_only");
    expect(pull).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();

    const offline = await runSyncCycle({
      syncEnabled: true,
      online: false,
      transport,
      localSnapshot: snap,
      meta: makeMeta(),
    });
    expect(offline.status).toBe("offline");
    expect(pull).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("pushes first snapshot, fast-forwards empty second device, and advances revisions", async () => {
    const server = makeFakeServer();
    const laptopSnap = createEmptySnapshot();
    laptopSnap.profile.displayName = "Altamash";

    const r1 = await runSyncCycle({
      syncEnabled: true,
      online: true,
      transport: server.transport,
      localSnapshot: laptopSnap,
      meta: makeMeta({ deviceId: "dev_laptop" }),
    });
    expect(r1.status).toBe("synced");
    expect(r1.meta.lastSyncedRevision).toBe(1);

    const phoneSnap = createEmptySnapshot();
    const r2 = await runSyncCycle({
      syncEnabled: true,
      online: true,
      transport: server.transport,
      localSnapshot: phoneSnap,
      meta: makeMeta({ deviceId: "dev_phone" }),
    });
    expect(r2.status).toBe("synced");
    expect(r2.pulledSnapshot?.profile.displayName).toBe("Altamash");
    expect(r2.meta.lastSyncedRevision).toBe(1);
  });

  it("AT-026: surfaces conflict when both devices diverge and supports keep-local and use-remote", async () => {
    const server = makeFakeServer();
    const baseSnap = createEmptySnapshot();
    const initRes = await runSyncCycle({
      syncEnabled: true,
      online: true,
      transport: server.transport,
      localSnapshot: baseSnap,
      meta: makeMeta({ deviceId: "dev_laptop" }),
    });

    // Phone pushes rev 2
    const phoneSnap = structuredClone(baseSnap);
    phoneSnap.profile.displayName = "Phone Edit";
    const phoneMeta = {
      ...initRes.meta,
      deviceId: "dev_phone",
    };
    const rPhone = await runSyncCycle({
      syncEnabled: true,
      online: true,
      transport: server.transport,
      localSnapshot: phoneSnap,
      meta: phoneMeta,
    });
    expect(rPhone.meta.lastSyncedRevision).toBe(2);

    // Laptop edits offline from rev 1 -> tries to sync -> MUST report conflict!
    const laptopDirty = structuredClone(baseSnap);
    laptopDirty.profile.displayName = "Laptop Edit";
    const conflictRes = await runSyncCycle({
      syncEnabled: true,
      online: true,
      transport: server.transport,
      localSnapshot: laptopDirty,
      meta: initRes.meta,
    });
    expect(conflictRes.status).toBe("conflict");
    expect(conflictRes.conflict).toBeDefined();

    // Verify Keep Local updates server to rev 3
    const kept = await resolveConflictKeepLocal(
      server.transport,
      conflictRes.conflict!,
      initRes.meta,
    );
    expect(kept.status).toBe("synced");
    expect(kept.meta.lastSyncedRevision).toBe(3);
    expect(server.getRemote()?.payload.profile.displayName).toBe("Laptop Edit");

    // Verify Use Remote pulls cloud snapshot cleanly
    const used = resolveConflictUseRemote(conflictRes.conflict!, initRes.meta);
    expect(used.status).toBe("synced");
    expect(used.pulledSnapshot?.profile.displayName).toBe("Phone Edit");
    expect(used.meta.lastSyncedChecksum).toBe(await computeCanonicalSnapshotChecksum(phoneSnap));
  });

  it("AT-027: stops immediately when device is revoked", async () => {
    const server = makeFakeServer();
    server.revoke("dev_stolen");
    const snap = createEmptySnapshot();

    const res = await runSyncCycle({
      syncEnabled: true,
      online: true,
      transport: server.transport,
      localSnapshot: snap,
      meta: makeMeta({ deviceId: "dev_stolen" }),
    });
    expect(res.status).toBe("revoked");
  });

  it("produces identical canonical checksums even when Postgres jsonb reorders object keys", async () => {
    const a = createEmptySnapshot();
    const reorderedProfile = Object.fromEntries(Object.entries(a.profile).reverse());
    const b = { ...a, profile: reorderedProfile as typeof a.profile };
    const hashA = await computeCanonicalSnapshotChecksum(a);
    const hashB = await computeCanonicalSnapshotChecksum(b);
    expect(hashA).toBe(hashB);
  });
});
