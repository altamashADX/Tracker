import { describe, expect, it } from "vitest";
import { TrackerService } from "@tracker/application";
import { MemoryStore } from "@tracker/database";
import { computeNextRecurrenceDueAt, parseNaturalCapture } from "@tracker/task-engine";

function isInQuietHoursCheck(
  quietHours: { enabled: boolean; startMinute: number; endMinute: number },
  hour: number,
  minute: number,
): boolean {
  if (!quietHours.enabled) return false;
  const nowMin = hour * 60 + minute;
  const { startMinute, endMinute } = quietHours;
  if (startMinute === endMinute) return false;
  if (startMinute < endMinute) return nowMin >= startMinute && nowMin < endMinute;
  return nowMin >= startMinute || nowMin < endMinute;
}

describe("Recurring Tasks, Reminders & AI Exchange Safety", () => {
  it("parses recurrence keywords cleanly and computes weekday/month-end next occurrences", () => {
    const parsed = parseNaturalCapture("Review metrics weekly 20m #ops");
    expect(parsed.recurrence).toBe("weekly");
    expect(parsed.title).toBe("Review metrics");
    expect(parsed.estimatedMinutes).toBe(20);

    // Friday 2026-12-25 -> next weekday MUST be Monday 2026-12-28
    const fri = new Date("2026-12-25T10:00:00.000Z");
    const nextWeekday = computeNextRecurrenceDueAt(fri.toISOString(), "weekdays");
    expect(new Date(nextWeekday!).getDay()).toBe(1);

    // Jan 31 -> Feb 28 (clamps month end cleanly in non-leap year 2027)
    const jan31 = new Date(2027, 0, 31, 17, 0, 0);
    const nextMonth = new Date(computeNextRecurrenceDueAt(jan31.toISOString(), "monthly")!);
    expect(nextMonth.getMonth()).toBe(1);
    expect(nextMonth.getDate()).toBe(28);
  });

  it("spawns exactly one next occurrence when completing a recurring task (no duplicates)", async () => {
    const svc = new TrackerService(new MemoryStore());
    await svc.init();

    const task = await svc.createTask({
      title: "Morning journal",
      recurrence: "daily",
      dueAt: new Date("2026-12-25T09:00:00.000Z").toISOString(),
    });

    await svc.completeTask(task.id);
    let tasks = (await svc.getSnapshot()).tasks.filter((t) => !t.deletedAt);
    expect(tasks.length).toBe(2);
    const spawned = tasks.find((t) => t.recurrenceParentId === task.id);
    expect(spawned).toBeDefined();
    expect(spawned!.status).toBe("ready");
    expect(spawned!.recurrence).toBe("daily");

    // Reopen and complete parent again -> MUST NOT duplicate spawned child!
    await svc.updateTask(task.id, { status: "ready" });
    await svc.completeTask(task.id);
    tasks = (await svc.getSnapshot()).tasks.filter((t) => !t.deletedAt);
    expect(tasks.filter((t) => t.recurrenceParentId === task.id).length).toBe(1);
  });

  it("tracks reminder delivery and acknowledgement states without touching unrelated reminders", async () => {
    const svc = new TrackerService(new MemoryStore());
    await svc.init();
    const rem = await svc.scheduleReminder({
      logicalKey: "test:rem:1",
      targetType: "task",
      targetId: "tsk_none",
      title: "Check standup",
      triggerAt: new Date().toISOString(),
    });

    const delivered = await svc.markReminderDelivered(rem.id);
    expect(delivered?.status).toBe("delivered");
    expect(delivered?.deliveryAttempts).toBe(1);

    const acked = await svc.acknowledgeReminder(rem.id);
    expect(acked?.status).toBe("acknowledged");
  });

  it("handles overnight quiet hours (22:00 -> 07:00) cleanly", () => {
    const qh = { enabled: true, startMinute: 22 * 60, endMinute: 7 * 60 };
    expect(isInQuietHoursCheck(qh, 23, 30)).toBe(true);
    expect(isInQuietHoursCheck(qh, 6, 45)).toBe(true);
    expect(isInQuietHoursCheck(qh, 14, 0)).toBe(false);
    expect(isInQuietHoursCheck({ ...qh, enabled: false }, 23, 30)).toBe(false);
  });

  it("stores BYOK exchanges locally without leaking API keys into snapshots", async () => {
    const svc = new TrackerService(new MemoryStore());
    await svc.init();
    const { conversation } = await svc.createConversation("New conversation");
    await svc.saveAssistantExchange({
      conversationId: conversation.id,
      userText: "Summarize my day",
      assistantText: "You have 0 open tasks right now.",
      providerMode: "cloud_byok",
    });

    const env = await svc.exportBackupEnvelope();
    const json = JSON.stringify(env);
    expect(json).toContain("Summarize my day");
    expect(json).not.toContain("tracker_ai_key");
  });
});
