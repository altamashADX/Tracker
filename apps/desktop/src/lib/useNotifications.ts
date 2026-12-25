import { useCallback, useEffect, useRef, useState } from "react";
import type { TrackerService } from "@tracker/application";
import type { QuietHours, TrackerSnapshotData } from "@tracker/domain";

export type NotificationPermissionState = "default" | "granted" | "denied" | "unsupported";

/**
 * Checks whether a timestamp falls within configured quiet hours.
 * Correctly handles overnight spans such as 22:00 -> 07:00.
 */
export function isInQuietHours(quietHours: QuietHours, date = new Date()): boolean {
  if (!quietHours.enabled) return false;
  const nowMin = date.getHours() * 60 + date.getMinutes();
  const { startMinute, endMinute } = quietHours;
  if (startMinute === endMinute) return false;
  if (startMinute < endMinute) {
    return nowMin >= startMinute && nowMin < endMinute;
  }
  return nowMin >= startMinute || nowMin < endMinute;
}

async function dispatchOsNotification(title: string, body: string): Promise<void> {
  if ("serviceWorker" in navigator) {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg && typeof reg.showNotification === "function") {
      await reg.showNotification(title, {
        body,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
      });
      return;
    }
  }
  new Notification(title, { body, icon: "/icons/icon-192.png" });
}

export interface BrowserNotificationsController {
  permission: NotificationPermissionState;
  inQuietHours: boolean;
  requestPermission: () => Promise<NotificationPermissionState>;
  sendTestNotification: () => Promise<boolean>;
}

export function useBrowserNotifications(params: {
  service: TrackerService | null;
  snapshot: TrackerSnapshotData | null;
  refresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}): BrowserNotificationsController {
  const { service, snapshot, refresh, onNotice } = params;
  const supported = typeof window !== "undefined" && "Notification" in window;
  const [permission, setPermission] = useState<NotificationPermissionState>(
    supported ? Notification.permission : "unsupported",
  );

  const firedKeysRef = useRef(new Set<string>());
  const serviceRef = useRef(service);
  serviceRef.current = service;
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const noticeRef = useRef(onNotice);
  noticeRef.current = onNotice;

  const requestPermission = useCallback(async (): Promise<NotificationPermissionState> => {
    if (!supported) return "unsupported";
    const result = await Notification.requestPermission();
    setPermission(result);
    return result;
  }, [supported]);

  const sendTestNotification = useCallback(async (): Promise<boolean> => {
    if (!supported) return false;
    const perm = permission === "granted" ? "granted" : await requestPermission();
    if (perm !== "granted") return false;
    await dispatchOsNotification("Tracker reminder test", "Browser notifications are active while Tracker is open.");
    return true;
  }, [supported, permission, requestPermission]);

  useEffect(() => {
    if (!supported || permission !== "granted") return;

    const tick = async () => {
      const svc = serviceRef.current;
      const snap = snapshotRef.current;
      if (!svc || !snap) return;
      if (isInQuietHours(snap.profile.quietHours)) return;

      const nowMs = Date.now();
      const dueReminders = snap.reminders.filter(
        (r) =>
          r.status === "scheduled" &&
          !firedKeysRef.current.has(r.logicalKey) &&
          new Date(r.triggerAt).getTime() <= nowMs,
      );

      if (dueReminders.length === 0) return;

      for (const rem of dueReminders) {
        firedKeysRef.current.add(rem.logicalKey);
        try {
          await dispatchOsNotification("Tracker Reminder", rem.title);
          await svc.markReminderDelivered(rem.id);
          noticeRef.current(`Reminder: ${rem.title}`);
        } catch (err) {
          await svc.markReminderDelivered(rem.id, err instanceof Error ? err.message : "Notification failed");
        }
      }
      await refreshRef.current();
    };

    void tick();
    const timer = window.setInterval(() => void tick(), 30_000);
    return () => window.clearInterval(timer);
  }, [supported, permission]);

  return {
    permission,
    inQuietHours: snapshot ? isInQuietHours(snapshot.profile.quietHours) : false,
    requestPermission,
    sendTestNotification,
  };
}
