import { useCallback, useEffect, useState } from "react";
import { TrackerService, type DayReplaySummary } from "@tracker/application";
import { IndexedDbStore, MemoryStore } from "@tracker/database";
import type { StorageStats, TrackerSnapshotData } from "@tracker/domain";

export interface TrackerController {
  ready: boolean;
  service: TrackerService | null;
  snapshot: TrackerSnapshotData | null;
  stats: StorageStats | null;
  dayReplay: DayReplaySummary | null;
  storageError: string | null;
  refresh: () => Promise<void>;
}

export function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function useTracker(): TrackerController {
  const [service, setService] = useState<TrackerService | null>(null);
  const [snapshot, setSnapshot] = useState<TrackerSnapshotData | null>(null);
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [dayReplay, setDayReplay] = useState<DayReplaySummary | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const loadState = useCallback(async (svc: TrackerService) => {
    const [snap, st, replay] = await Promise.all([
      svc.getSnapshot(),
      svc.getStorageStats(),
      svc.getDayReplay(todayISO()),
    ]);
    setSnapshot(snap);
    setStats(st);
    setDayReplay(replay);
    document.documentElement.dataset.theme = snap.profile.theme;
    document.documentElement.dataset.reducedMotion = snap.profile.reducedMotion ? "true" : "false";
  }, []);

  useEffect(() => {
    let active = true;
    async function boot() {
      let store;
      try {
        store = new IndexedDbStore();
        await store.init();
      } catch (err) {
        if (active) {
          setStorageError(
            `IndexedDB unavailable (${err instanceof Error ? err.message : "restricted context"}). Using ephemeral memory storage.`,
          );
        }
        store = new MemoryStore();
        await store.init();
      }
      const svc = new TrackerService(store);
      if (!active) return;
      setService(svc);
      await loadState(svc);
      setReady(true);
    }
    void boot();
    return () => {
      active = false;
    };
  }, [loadState]);

  const refresh = useCallback(async () => {
    if (!service) return;
    await loadState(service);
  }, [service, loadState]);

  return { ready, service, snapshot, stats, dayReplay, storageError, refresh };
}
