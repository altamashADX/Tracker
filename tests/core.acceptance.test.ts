import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { TrackerService } from "@tracker/application";
import { SqliteStore } from "../packages/database/src/sqlite-store.js";
import { MemoryStore } from "@tracker/database";
import { calculatePriority } from "@tracker/priority-engine";
import { parseNaturalCapture, wouldCreateCycle } from "@tracker/task-engine";
import { detectScheduleConflicts, generateScheduleProposal } from "@tracker/scheduling-engine";
import { AdxAssignmentEnvelopeV1Schema, AdxProgressUpdateV1Schema } from "@tracker/contracts";

describe("Tracker Core — PRD Acceptance Tests (SQLite + Domain Engines)", () => {
  it("AT-001 & AT-002: persists tasks in real SQLite across close & reopen with FTS5 search", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tracker-sqlite-"));
    const dbPath = path.join(tmpDir, "tracker.sqlite");

    const store1 = new SqliteStore(dbPath);
    const svc1 = new TrackerService(store1);
    await svc1.init();

    const created = await svc1.createTask({
      title: "Finalize ADG commercial quotation",
      sourceText: "Finalize ADG commercial quotation 45m tomorrow #business",
      estimatedMinutes: 45,
      tags: ["business"],
    });
    const hits1 = await svc1.search("commercial");
    expect(hits1.some((h) => h.id === created.id)).toBe(true);
    const integrity = await svc1.checkIntegrity();
    expect(integrity.ok).toBe(true);
    await store1.close();

    // Reopen database from disk to verify persistence (AT-002)
    const store2 = new SqliteStore(dbPath);
    const svc2 = new TrackerService(store2);
    await svc2.init();
    const snap = await svc2.getSnapshot();
    expect(snap.tasks.some((t) => t.id === created.id)).toBe(true);
    await store2.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("AT-003 & AT-004: parses clear natural capture and refuses to invent ambiguous dates", () => {
    const clear = parseNaturalCapture("Send revised BOQ to Nirala 45m tomorrow P1 #business", {
      now: new Date("2026-12-24T10:00:00.000Z"),
    });
    expect(clear.kind).toBe("commitment");
    expect(clear.counterparty).toBe("Nirala");
    expect(clear.estimatedMinutes).toBe(45);
    expect(clear.priorityOverride).toBe(1);
    expect(clear.dueAt).not.toBeNull();
    expect(clear.ambiguousDate).toBe(false);

    const ambiguous = parseNaturalCapture("Refactor backup engine sometime next week");
    expect(ambiguous.dueAt).toBeNull();
    expect(ambiguous.ambiguousDate).toBe(true);
    expect(ambiguous.ambiguityQuestion).toBeTruthy();
  });

  it("AT-006, AT-007 & AT-008: detects overlaps, protects fixed events, and generates Plan Diff", () => {
    const workingHours = { startMinute: 9 * 60, endMinute: 13 * 60, daysOfWeek: [1, 2, 3, 4, 5] };
    const dateISO = "2026-12-24";
    const fixedEvent = {
      id: "evt_1",
      title: "Client Review",
      description: "",
      startAt: new Date(2026, 11, 24, 10, 0).toISOString(),
      endAt: new Date(2026, 11, 24, 11, 0).toISOString(),
      isFixed: true,
      isLocked: true,
      projectId: null,
      contactId: null,
      source: "user" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
    };

    const overlapConflicts = detectScheduleConflicts(
      dateISO,
      [fixedEvent],
      [
        {
          id: "blk_bad",
          taskId: "t1",
          eventId: null,
          title: "Clashing task",
          startAt: new Date(2026, 11, 24, 10, 30).toISOString(),
          endAt: new Date(2026, 11, 24, 11, 30).toISOString(),
          isLocked: false,
          source: "user",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      [],
      workingHours,
    );
    expect(overlapConflicts.some((c) => c.kind === "overlap")).toBe(true);

    const tasks = [
      {
        id: "t1",
        title: "High priority quote",
        description: "",
        sourceText: "High priority quote",
        status: "ready" as const,
        projectId: null,
        parentTaskId: null,
        goalId: null,
        prioritySuggested: 0 as const,
        priorityOverride: null,
        priorityScore: 120,
        priorityFactors: [],
        importance: 5,
        urgency: 5,
        consequence: 5,
        estimatedMinutes: 45,
        actualMinutes: 0,
        startAt: null,
        dueAt: null,
        deadlineHard: false,
        tags: [],
        source: "user" as const,
        archivedReason: null,
        completedAt: null,
        revision: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deletedAt: null,
      },
      {
        id: "t2",
        title: "Overflow task",
        description: "",
        sourceText: "Overflow task",
        status: "ready" as const,
        projectId: null,
        parentTaskId: null,
        goalId: null,
        prioritySuggested: 3 as const,
        priorityOverride: null,
        priorityScore: 40,
        priorityFactors: [],
        importance: 2,
        urgency: 2,
        consequence: 2,
        estimatedMinutes: 240,
        actualMinutes: 0,
        startAt: null,
        dueAt: null,
        deadlineHard: false,
        tags: [],
        source: "user" as const,
        archivedReason: null,
        completedAt: null,
        revision: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deletedAt: null,
      },
    ];

    const proposal = generateScheduleProposal({
      dateISO,
      tasks,
      events: [fixedEvent],
      existingBlocks: [],
      workingHours,
      bufferMinutes: 10,
    });
    expect(proposal.proposedBlocks.length).toBe(1);
    expect(proposal.unscheduledTaskIds).toContain("t2");
    expect(proposal.diff.some((d) => d.taskId === "t1" && d.action === "added")).toBe(true);
    // Ensure fixed event slot [10:00..11:00] was respected
    const t1Block = proposal.proposedBlocks[0]!;
    expect(new Date(t1Block.endAt).getTime()).toBeLessThanOrEqual(new Date(fixedEvent.startAt).getTime());
  });

  it("AT-009 & AT-010: deduplicates reminders and cancels obsolete reminders upon task completion", async () => {
    const svc = new TrackerService(new SqliteStore(":memory:"));
    await svc.init();
    const task = await svc.createTask({
      title: "Submit report",
      dueAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    const r1 = await svc.scheduleReminder({
      logicalKey: `task:${task.id}:due`,
      targetType: "task",
      targetId: task.id,
      title: "Due soon",
      triggerAt: new Date(Date.now() + 1800_000).toISOString(),
    });
    const r2 = await svc.scheduleReminder({
      logicalKey: `task:${task.id}:due`,
      targetType: "task",
      targetId: task.id,
      title: "Due soon duplicate",
      triggerAt: new Date(Date.now() + 1800_000).toISOString(),
    });
    expect(r1.id).toBe(r2.id);

    await svc.completeTask(task.id);
    const snap = await svc.getSnapshot();
    const taskReminders = snap.reminders.filter((r) => r.targetId === task.id);
    expect(taskReminders.every((r) => r.status === "cancelled")).toBe(true);
  });

  it("AT-013, AT-015 & AT-016: enforces 100-thread retention cap while preserving memories, and excludes deleted memory", async () => {
    const svc = new TrackerService(new MemoryStore());
    await svc.init();

    const mem = await svc.createMemory({
      content: "User prefers mornings for deep work",
      category: "Preference",
      confidence: "confirmed",
    });

    for (let i = 0; i < 103; i++) {
      await svc.createConversation(`Thread ${i}`);
    }
    const snap = await svc.getSnapshot();
    expect(snap.conversations.length).toBe(100);
    expect((await svc.searchMemories("mornings")).length).toBe(1);

    await svc.deleteMemory(mem.id);
    expect((await svc.searchMemories("mornings")).length).toBe(0);
  });

  it("AT-017: exports and restores backup envelope with SHA-256 verification and rejects tampering", async () => {
    const svc = new TrackerService(new SqliteStore(":memory:"));
    await svc.init();
    await svc.createTask({ title: "Backup target task" });
    const env = await svc.exportBackupEnvelope();
    const raw = JSON.stringify(env);

    // Tampered copy must be rejected
    const tampered = JSON.stringify({ ...env, data: { ...env.data, tasks: [] } });
    await expect(svc.restoreBackupEnvelope(tampered)).rejects.toThrow(/checksum/i);

    // Clean restore into a fresh SQLite DB succeeds
    const svc2 = new TrackerService(new SqliteStore(":memory:"));
    await svc2.init();
    const restored = await svc2.restoreBackupEnvelope(raw);
    expect(restored.ok).toBe(true);
    expect((await svc2.getSnapshot()).tasks.some((t) => t.title === "Backup target task")).toBe(true);
  });

  it("AT-019, AT-020 & AT-021: blocks invalid tool calls, unapproved actions, and cloud AI when disabled", async () => {
    const svc = new TrackerService(new MemoryStore());
    await svc.init();

    // Invalid tool call (AT-019)
    const bad = await svc.executeToolCall({ tool: "delete_everything", args: {} });
    expect(bad.ok).toBe(false);

    // Approval required action blocked (AT-020)
    const prop = await svc.proposeSchedule("2026-12-24");
    const blocked = await svc.executeToolCall({
      tool: "apply_schedule_proposal",
      args: { proposalId: prop.id, approvedByUser: true },
      approvedByUser: false,
      actor: "ai",
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.requiresApproval).toBe(true);

    // Cloud AI disabled guardrail (AT-021)
    await expect(svc.assertCloudAiPermitted()).rejects.toThrow(/disabled/i);
  });

  it("PRI-001..PRI-004 & dependency cycle check & ADX OS boundary schemas", () => {
    const result = calculatePriority({
      importance: 5,
      urgency: 5,
      consequence: 4,
      dueAt: new Date(Date.now() + 3600_000).toISOString(),
      deadlineHard: true,
      blocksOtherCount: 2,
      isBlocked: false,
      priorityOverride: 2,
    });
    expect(result.suggested).toBe(0);
    expect(result.effective).toBe(2); // manual override respected
    expect(result.factors.length).toBeGreaterThan(3);

    expect(
      wouldCreateCycle(
        [{ id: "d1", predecessorTaskId: "a", successorTaskId: "b", createdAt: "" }],
        "b",
        "a",
      ),
    ).toBe(true);

    const parsedAdx = AdxAssignmentEnvelopeV1Schema.safeParse({
      contractVersion: "adx.assignment.v1",
      externalId: "ext_1",
      workspaceId: "ws_1",
      title: "Review vendor contract",
      issuedAt: new Date().toISOString(),
    });
    expect(parsedAdx.success).toBe(true);

    const badAdxProgress = AdxProgressUpdateV1Schema.safeParse({
      contractVersion: "adx.progress.v1",
      externalId: "ext_1",
      status: "completed",
      updatedAt: new Date().toISOString(),
      userApproved: false,
    });
    expect(badAdxProgress.success).toBe(false);
  });
});
