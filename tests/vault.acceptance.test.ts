import { describe, expect, it } from "vitest";
import { TrackerService } from "@tracker/application";
import { MemoryStore } from "@tracker/database";

function offsetDateISO(deltaDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + deltaDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

describe("Tracker Vault — Commitments, Follow-ups, Goals, Habits, Notes & Decisions", () => {
  it("tracks commitments, renegotiates due dates while rotating reminders, and updates follow-ups", async () => {
    const svc = new TrackerService(new MemoryStore());
    await svc.init();

    const originalDue = new Date(Date.now() + 86400_000).toISOString();
    const nextDue = new Date(Date.now() + 3 * 86400_000).toISOString();
    const com = await svc.createCommitment({
      title: "Send revised BOQ",
      counterparty: "Nirala",
      direction: "owed_by_me",
      dueAt: originalDue,
    });

    const fu = await svc.createFollowUp({
      commitmentId: com.id,
      nextAction: "Call procurement lead",
      dueAt: originalDue,
    });
    expect(fu.status).toBe("open");

    const reneg = await svc.renegotiateCommitment(com.id, nextDue, "Client asked for Friday");
    expect(reneg.status).toBe("renegotiated");
    expect(reneg.renegotiationNote).toBe("Client asked for Friday");

    const snap1 = await svc.getSnapshot();
    const scheduled = snap1.reminders.filter((r) => r.targetId === com.id && r.status === "scheduled");
    const cancelled = snap1.reminders.filter((r) => r.targetId === com.id && r.status === "cancelled");
    expect(cancelled.length).toBe(1);
    expect(scheduled.length).toBe(1);

    await svc.updateCommitmentStatus(com.id, "fulfilled");
    const snap2 = await svc.getSnapshot();
    expect(snap2.reminders.filter((r) => r.targetId === com.id && r.status === "scheduled").length).toBe(0);

    const doneFu = await svc.updateFollowUpStatus(fu.id, "done");
    expect(doneFu.status).toBe("done");
  });

  it("manages goals, milestones, and computes consecutive habit streaks accurately", async () => {
    const svc = new TrackerService(new MemoryStore());
    await svc.init();

    const goal = await svc.createGoal({ title: "Ship Tracker v1", category: "Projects" });
    const ms = await svc.createMilestone({ goalId: goal.id, title: "Launch Vault UI" });
    expect(ms.completedAt).toBeNull();

    const toggled = await svc.toggleMilestone(ms.id);
    expect(toggled.completedAt).not.toBeNull();

    const achieved = await svc.updateGoalStatus(goal.id, "achieved");
    expect(achieved.status).toBe("achieved");

    const habit = await svc.createHabit({ title: "Read 20 pages", frequency: "daily", targetMinutes: 25 });
    await svc.toggleHabitForDate(habit.id, offsetDateISO(-2));
    await svc.toggleHabitForDate(habit.id, offsetDateISO(-1));
    const day0 = await svc.toggleHabitForDate(habit.id, offsetDateISO(0));
    expect(day0.habit.streak).toBe(3);

    // Unchecking today leaves yesterday's 2-day streak intact
    const unchecked = await svc.toggleHabitForDate(habit.id, offsetDateISO(0));
    expect(unchecked.habit.streak).toBe(2);
  });

  it("creates, edits, searches, and soft-deletes notes alongside immutable decision logs", async () => {
    const svc = new TrackerService(new MemoryStore());
    await svc.init();

    const note = await svc.createNote("Pricing draft", "Initial 10% buffer", ["adg"]);
    const updated = await svc.updateNote(note.id, {
      title: "Pricing draft v2",
      content: "Raised buffer to 12% contingency",
      tags: ["adg", "pricing"],
    });
    expect(updated.title).toBe("Pricing draft v2");
    expect((await svc.search("contingency")).length).toBe(1);

    await svc.deleteNote(note.id);
    expect((await svc.getSnapshot()).notes.filter((n) => !n.deletedAt).length).toBe(0);
    expect((await svc.search("contingency")).length).toBe(0);

    const decision = await svc.createDecision("Keep sync optional", "Offline local core first");
    expect(decision.title).toBe("Keep sync optional");
  });
});
