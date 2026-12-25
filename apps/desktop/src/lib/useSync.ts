import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TrackerSnapshotData } from "@tracker/domain";
import { createId } from "@tracker/domain";
import {
  resolveConflictKeepLocal,
  resolveConflictUseRemote,
  runSyncCycle,
  type SyncConflict,
  type SyncDevice,
  type SyncMetadata,
  type SyncStatus,
} from "@tracker/sync-engine";
import {
  createTrackerSupabaseClient,
  SupabaseSyncTransport,
} from "@tracker/sync-engine/supabase";

const META_STORAGE_KEY = "tracker_sync_meta_v1";

function detectDeviceName(): string {
  if (typeof navigator === "undefined") return "Browser";
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return "Android";
  if (/Mac/i.test(ua)) return "Mac Browser";
  if (/Windows/i.test(ua)) return "Windows Browser";
  if (/Linux/i.test(ua)) return "Linux Browser";
  return "Browser";
}

function loadSyncMeta(): SyncMetadata {
  try {
    const raw = window.localStorage.getItem(META_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SyncMetadata>;
      if (parsed.deviceId) {
        return {
          deviceId: parsed.deviceId,
          deviceName: parsed.deviceName ?? detectDeviceName(),
          lastSyncedRevision: Number(parsed.lastSyncedRevision ?? 0),
          lastSyncedChecksum: parsed.lastSyncedChecksum ?? null,
          lastSyncedAt: parsed.lastSyncedAt ?? null,
        };
      }
    }
  } catch {
    // Ignore storage read errors.
  }
  const fresh: SyncMetadata = {
    deviceId: createId("dev"),
    deviceName: detectDeviceName(),
    lastSyncedRevision: 0,
    lastSyncedChecksum: null,
    lastSyncedAt: null,
  };
  try {
    window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(fresh));
  } catch {
    // Ignore storage write errors.
  }
  return fresh;
}

function persistSyncMeta(meta: SyncMetadata): void {
  try {
    window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore.
  }
}

export interface SyncController {
  configured: boolean;
  userEmail: string | null;
  status: SyncStatus;
  lastMessage: string | null;
  meta: SyncMetadata;
  conflict: SyncConflict | null;
  devices: SyncDevice[];
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signUpWithPassword: (email: string, password: string) => Promise<string>;
  sendMagicLink: (email: string) => Promise<string>;
  signOut: () => Promise<void>;
  syncNow: (overrideSnapshot?: TrackerSnapshotData) => Promise<void>;
  resolveKeepLocal: () => Promise<void>;
  resolveUseRemote: () => Promise<void>;
  refreshDevices: () => Promise<void>;
  revokeDevice: (deviceId: string) => Promise<void>;
}

export function useSupabaseSync(params: {
  snapshot: TrackerSnapshotData | null;
  isOnline: boolean;
  applyPulledSnapshot: (snap: TrackerSnapshotData) => Promise<void>;
  onNotice: (msg: string) => void;
}): SyncController {
  const { snapshot, isOnline, applyPulledSnapshot, onNotice } = params;
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? "";
  const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? "";
  const configured = Boolean(supabaseUrl && supabaseAnonKey);

  const client = useMemo(
    () => (configured ? createTrackerSupabaseClient({ url: supabaseUrl, anonKey: supabaseAnonKey }) : null),
    [configured, supabaseUrl, supabaseAnonKey],
  );
  const transport = useMemo(() => (client ? new SupabaseSyncTransport(client) : null), [client]);

  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [meta, setMeta] = useState<SyncMetadata>(() => loadSyncMeta());
  const [status, setStatus] = useState<SyncStatus>("local_only");
  const [lastMessage, setLastMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState<SyncConflict | null>(null);
  const [devices, setDevices] = useState<SyncDevice[]>([]);

  const syncingRef = useRef(false);
  const snapshotRef = useRef<TrackerSnapshotData | null>(snapshot);
  snapshotRef.current = snapshot;
  const metaRef = useRef<SyncMetadata>(meta);
  metaRef.current = meta;
  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;
  const statusRef = useRef(status);
  statusRef.current = status;
  const applyRef = useRef(applyPulledSnapshot);
  applyRef.current = applyPulledSnapshot;
  const noticeRef = useRef(onNotice);
  noticeRef.current = onNotice;

  // Keep auth subscription stable — never re-query session when toggling online/offline
  useEffect(() => {
    if (!client) return;
    let active = true;
    void client.auth.getSession().then(({ data }) => {
      if (!active) return;
      const email = data.session?.user?.email ?? null;
      setUserEmail(email);
      setStatus(email ? (isOnlineRef.current ? "idle" : "offline") : "local_only");
    });
    const { data: sub } = client.auth.onAuthStateChange((_evt, session) => {
      const email = session?.user?.email ?? null;
      setUserEmail(email);
      if (!email) {
        setStatus("local_only");
        setDevices([]);
      } else {
        setStatus((prev) => (prev === "local_only" ? (isOnlineRef.current ? "idle" : "offline") : prev));
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [client]);

  const refreshDevices = useCallback(async () => {
    if (!transport || !userEmail) return;
    try {
      const list = await transport.listDevices();
      setDevices(list);
    } catch (err) {
      setLastMessage(err instanceof Error ? err.message : "Could not load devices.");
    }
  }, [transport, userEmail]);

  const syncNow = useCallback(
    async (overrideSnapshot?: TrackerSnapshotData) => {
      const local = overrideSnapshot ?? snapshotRef.current;
      if (!local) return;
      if (!transport || !userEmail) {
        setStatus("local_only");
        return;
      }
      if (!isOnlineRef.current) {
        setStatus("offline");
        setLastMessage("Offline — changes saved locally in IndexedDB.");
        return;
      }
      if (syncingRef.current || conflict) return;

      syncingRef.current = true;
      setStatus("syncing");
      try {
        const result = await runSyncCycle({
          syncEnabled: true,
          online: isOnlineRef.current,
          transport,
          localSnapshot: local,
          meta: metaRef.current,
        });
        setMeta(result.meta);
        persistSyncMeta(result.meta);
        setStatus(result.status);
        setLastMessage(result.message ?? null);

        if (result.pulledSnapshot) {
          await applyRef.current(result.pulledSnapshot);
          if (result.message) noticeRef.current(result.message);
        } else if (result.conflict) {
          setConflict(result.conflict);
          noticeRef.current("Sync conflict detected — choose which version to keep.");
        }
        await refreshDevices();
      } catch (err) {
        setStatus("error");
        setLastMessage(err instanceof Error ? err.message : "Sync failed.");
      } finally {
        syncingRef.current = false;
      }
    },
    [transport, userEmail, conflict, refreshDevices],
  );

  // Debounced auto-sync only on meaningful state transitions (snapshot/online/auth changes).
  // Uses stable refs above so re-renders never trigger an infinite sync loop.
  useEffect(() => {
    if (!userEmail || !configured || !isOnline || !snapshot || conflict) return;
    if (statusRef.current === "revoked") return;
    const timer = window.setTimeout(() => {
      void syncNow(snapshot);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [userEmail, configured, isOnline, snapshot, conflict, syncNow]);

  const resolveKeepLocal = useCallback(async () => {
    if (!transport || !conflict) return;
    setStatus("syncing");
    const result = await resolveConflictKeepLocal(transport, conflict, metaRef.current);
    setMeta(result.meta);
    persistSyncMeta(result.meta);
    setStatus(result.status);
    setLastMessage(result.message ?? null);
    if (result.status === "synced") {
      setConflict(null);
      noticeRef.current("Conflict resolved: kept local copy and updated cloud.");
    }
  }, [transport, conflict]);

  const resolveUseRemote = useCallback(async () => {
    if (!conflict) return;
    const result = resolveConflictUseRemote(conflict, metaRef.current);
    setMeta(result.meta);
    persistSyncMeta(result.meta);
    setStatus(result.status);
    setLastMessage(result.message ?? null);
    setConflict(null);
    if (result.pulledSnapshot) {
      await applyRef.current(result.pulledSnapshot);
      noticeRef.current("Conflict resolved: loaded cloud workspace.");
    }
  }, [conflict]);

  const signInWithPassword = useCallback(
    async (email: string, password: string) => {
      if (!client) throw new Error("Supabase is not configured.");
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
      setStatus(isOnlineRef.current ? "idle" : "offline");
      noticeRef.current("Signed in. Syncing workspace…");
    },
    [client],
  );

  const signUpWithPassword = useCallback(
    async (email: string, password: string) => {
      if (!client) throw new Error("Supabase is not configured.");
      const { data, error } = await client.auth.signUp({ email, password });
      if (error) throw new Error(error.message);
      return data.session
        ? "Account created and signed in."
        : "Account created! Check your email to confirm, then sign in.";
    },
    [client],
  );

  const sendMagicLink = useCallback(
    async (email: string) => {
      if (!client) throw new Error("Supabase is not configured.");
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw new Error(error.message);
      return "Magic link sent! Open it on this device to finish signing in.";
    },
    [client],
  );

  const signOut = useCallback(async () => {
    if (!client) return;
    await client.auth.signOut();
    const reset: SyncMetadata = {
      ...metaRef.current,
      lastSyncedRevision: 0,
      lastSyncedChecksum: null,
      lastSyncedAt: null,
    };
    setMeta(reset);
    persistSyncMeta(reset);
    setConflict(null);
    setStatus("local_only");
    setLastMessage("Signed out. Local IndexedDB data remains safe on this device.");
    noticeRef.current("Signed out. Local data kept on device.");
  }, [client]);

  const revokeDevice = useCallback(
    async (deviceId: string) => {
      if (!transport) return;
      await transport.revokeDevice(deviceId);
      await refreshDevices();
      noticeRef.current("Device revoked.");
    },
    [transport, refreshDevices],
  );

  return {
    configured,
    userEmail,
    status: !isOnline && userEmail ? "offline" : status,
    lastMessage,
    meta,
    conflict,
    devices,
    signInWithPassword,
    signUpWithPassword,
    sendMagicLink,
    signOut,
    syncNow,
    resolveKeepLocal,
    resolveUseRemote,
    refreshDevices,
    revokeDevice,
  };
}
