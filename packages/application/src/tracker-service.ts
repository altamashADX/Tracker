import {
  createId,
  nowIso,
  TrackerError,
  type AuditEvent,
  type CalendarEvent,
  type Commitment,
  type Conversation,
  type Decision,
  type FocusSession,
  type FollowUp,
  type Goal,
  type Habit,
  type HabitEntry,
  type MemoryItem,
  type Message,
  type Milestone,
  type Note,
  type Project,
  type Reminder,
  type ScheduleProposal,
  type SearchHit,
  type StorageStats,
  type Task,
  type TimeBlock,
  type TrackerSnapshotData,
  type UserProfile,
} from "@tracker/domain";
import {
  CreateCalendarEventInputSchema,
  CreateCommitmentInputSchema,
  CreateFollowUpInputSchema,
  CreateMemoryInputSchema,
  CreateProjectInputSchema,
  CreateTaskInputSchema,
  TOOL_REGISTRY_SPECS,
  ToolCallRequestSchema,
  UpdateProfileInputSchema,
  UpdateTaskInputSchema,
  type BackupEnvelopeV1,
  type ToolCallRequest,
  type ToolName,
} from "@tracker/contracts";
import {
  createBackupEnvelope,
  createEmptySnapshot,
  verifyAndParseBackupEnvelope,
} from "@tracker/database";
import { EventEngine } from "@tracker/event-engine";
import { applyPriorityToTask } from "@tracker/priority-engine";
import type { TrackerStore } from "@tracker/repositories";
import { detectScheduleConflicts, generateScheduleProposal } from "@tracker/scheduling-engine";
import {
  computeNextRecurrenceDueAt,
  countDependentTasks,
  getBlockingPredecessorIds,
  parseNaturalCapture,
  wouldCreateCycle,
  type ParsedCaptureResult,
} from "@tracker/task-engine";
import { buildSampleSnapshot } from "./sample-data.js";

export interface CaptureOutcome {
  parsed: ParsedCaptureResult;
  task: Task | null;
  commitment: Commitment | null;
  needsClarification: boolean;
}

export interface DayReplaySummary {
  dateISO: string;
  plannedMinutes: number;
  completedMinutes: number;
  focusMinutes: number;
  completedTasks: number;
  totalTasks: number;
  interruptions: number;
  hourlyFocus: Array<{ hourLabel: string; planned: number; actual: number }>;
}

export interface ToolExecutionResult {
  tool: ToolName;
  ok: boolean;
  requiresApproval?: boolean;
  result?: unknown;
  error?: string;
  auditEventId: string;
}

export class TrackerService {
  public readonly events = new EventEngine();
  private lastBackupAt: string | null = null;

  constructor(private readonly store: TrackerStore) {}

  async init(): Promise<void> {
    await this.store.init();
  }

  async getSnapshot(): Promise<TrackerSnapshotData> {
    return this.store.exportSnapshot();
  }

  async getProfile(): Promise<UserProfile> {
    return this.store.getProfile();
  }

  async updateProfile(rawInput: unknown): Promise<UserProfile> {
    const parsed = UpdateProfileInputSchema.parse(rawInput);
    const current = await this.store.getProfile();
    const next: UserProfile = {
      ...current,
      ...parsed,
      workingHours: parsed.workingHours ?? current.workingHours,
      quietHours: parsed.quietHours ?? current.quietHours,
      updatedAt: nowIso(),
    };
    await this.store.saveProfile(next);
    await this.recordAudit("user", "UPDATE_PROFILE", "profile", next.id, "settings", "auto", { ...current }, { ...next });
    return next;
  }

  private async recordAudit(
    actor: AuditEvent["actor"],
    action: string,
    entityType: string,
    entityId: string,
    source: string,
    approvalStatus: AuditEvent["approvalStatus"],
    previousState: Record<string, unknown> | null,
    nextState: Record<string, unknown> | null,
  ): Promise<AuditEvent> {
    const event: AuditEvent = {
      id: createId("aud"),
      actor,
      action,
      entityType,
      entityId,
      source,
      approvalStatus,
      previousState,
      nextState,
      timestamp: nowIso(),
    };
    await this.store.appendAuditEvent(event);
    return event;
  }

  private async emitDomainEvent(
    type: Parameters<EventEngine["createEvent"]>[0],
    payload: Record<string, unknown>,
    dedupKey?: string,
  ): Promise<void> {
    const evt = this.events.createEvent(type, payload, dedupKey);
    await this.store.saveOutboxEvent(evt);
    const dispatched = await this.events.dispatch(evt);
    await this.store.saveOutboxEvent(dispatched);
  }

  async recalculateTaskPriorities(): Promise<void> {
    const [tasks, deps] = await Promise.all([
      this.store.listTasks(),
      this.store.listDependencies(),
    ]);
    for (const task of tasks) {
      const blocking = getBlockingPredecessorIds(task.id, tasks, deps);
      const dependentCount = countDependentTasks(task.id, deps);
      let next = applyPriorityToTask(task, dependentCount, blocking.length > 0);
      if (blocking.length > 0 && next.status !== "completed" && next.status !== "cancelled") {
        next = { ...next, status: "blocked" };
      } else if (blocking.length === 0 && next.status === "blocked") {
        next = { ...next, status: "ready" };
      }
      await this.store.saveTask(next);
    }
  }

  async createTask(rawInput: unknown, actor: AuditEvent["actor"] = "user"): Promise<Task> {
    const parsed = CreateTaskInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new TrackerError("VALIDATION_ERROR", "Invalid task input.", parsed.error.flatten());
    }
    const input = parsed.data;
    const now = nowIso();
    const base: Task = {
      id: createId("tsk"),
      title: input.title,
      description: input.description ?? "",
      sourceText: input.sourceText ?? input.title,
      status: input.status ?? "ready",
      projectId: input.projectId ?? null,
      parentTaskId: input.parentTaskId ?? null,
      goalId: input.goalId ?? null,
      prioritySuggested: 2,
      priorityOverride: input.priorityOverride ?? null,
      priorityScore: 0,
      priorityFactors: [],
      importance: input.importance ?? 3,
      urgency: input.urgency ?? 3,
      consequence: input.consequence ?? 3,
      estimatedMinutes: input.estimatedMinutes ?? 30,
      actualMinutes: 0,
      startAt: input.startAt ?? null,
      dueAt: input.dueAt ?? null,
      deadlineHard: input.deadlineHard ?? false,
      recurrence: input.recurrence ?? "none",
      recurrenceParentId: input.recurrenceParentId ?? null,
      tags: input.tags ?? [],
      source: input.source ?? (actor === "ai" ? "ai" : "user"),
      archivedReason: null,
      completedAt: null,
      revision: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    const task = applyPriorityToTask(base, 0, false);

    await this.store.transaction(async () => {
      await this.store.saveTask(task);
      if (task.dueAt) {
        await this.scheduleReminder({
          logicalKey: `task:${task.id}:due`,
          targetType: "task",
          targetId: task.id,
          title: `${task.title} due soon`,
          triggerAt: new Date(new Date(task.dueAt).getTime() - 30 * 60 * 1000).toISOString(),
        });
      }
      await this.recordAudit(actor, "CREATE_TASK", "task", task.id, task.source, "auto", null, {
        title: task.title,
        status: task.status,
      });
    });

    await this.emitDomainEvent("TASK_CAPTURED", { taskId: task.id, title: task.title }, `capture:${task.id}`);
    return task;
  }

  async updateTask(taskId: string, rawPatch: unknown, actor: AuditEvent["actor"] = "user"): Promise<Task> {
    const existing = await this.store.getTask(taskId);
    if (!existing) throw new TrackerError("NOT_FOUND", `Task ${taskId} not found.`);
    const parsed = UpdateTaskInputSchema.safeParse(rawPatch);
    if (!parsed.success) {
      throw new TrackerError("VALIDATION_ERROR", "Invalid task update.", parsed.error.flatten());
    }
    const patch = parsed.data;
    const merged: Task = {
      ...existing,
      ...patch,
      updatedAt: nowIso(),
      revision: existing.revision + 1,
      completedAt:
        patch.status === "completed" ? existing.completedAt ?? nowIso() : patch.status ? null : existing.completedAt,
    };
    const deps = await this.store.listDependencies();
    const allTasks = await this.store.listTasks();
    const blocking = getBlockingPredecessorIds(taskId, allTasks, deps);
    const updated = applyPriorityToTask(merged, countDependentTasks(taskId, deps), blocking.length > 0);

    await this.store.transaction(async () => {
      await this.store.saveTask(updated);
      if (
        updated.status === "completed" ||
        updated.status === "cancelled" ||
        updated.status === "archived"
      ) {
        await this.cancelRemindersForTarget("task", updated.id);
      }
      await this.recordAudit(
        actor,
        "UPDATE_TASK",
        "task",
        updated.id,
        actor,
        "auto",
        { status: existing.status, title: existing.title },
        { status: updated.status, title: updated.title },
      );
    });

    if (updated.status === "completed" && existing.status !== "completed") {
      // Safe recurrence materialisation (TSK-009): spawn at most one next occurrence per completed parent
      const rec = updated.recurrence ?? "none";
      if (rec !== "none") {
        const currentTasks = await this.store.listTasks();
        const alreadySpawned = currentTasks.some((t) => !t.deletedAt && t.recurrenceParentId === updated.id);
        if (!alreadySpawned) {
          const nextDueAt = computeNextRecurrenceDueAt(updated.dueAt, rec);
          await this.createTask(
            {
              title: updated.title,
              description: updated.description,
              sourceText: updated.sourceText,
              projectId: updated.projectId,
              parentTaskId: updated.parentTaskId,
              goalId: updated.goalId,
              priorityOverride: updated.priorityOverride,
              importance: updated.importance,
              urgency: updated.urgency,
              consequence: updated.consequence,
              estimatedMinutes: updated.estimatedMinutes,
              dueAt: nextDueAt,
              deadlineHard: updated.deadlineHard,
              recurrence: rec,
              recurrenceParentId: updated.id,
              tags: updated.tags,
              source: "user",
              status: "ready",
            },
            "system",
          );
        }
      }
      await this.recalculateTaskPriorities();
      await this.emitDomainEvent("TASK_COMPLETED", { taskId: updated.id }, `complete:${updated.id}:${updated.revision}`);
    } else {
      await this.emitDomainEvent("TASK_UPDATED", { taskId: updated.id });
    }
    return updated;
  }

  async completeTask(taskId: string, actor: AuditEvent["actor"] = "user"): Promise<Task> {
    return this.updateTask(taskId, { status: "completed" }, actor);
  }

  async addTaskDependency(predecessorTaskId: string, successorTaskId: string): Promise<void> {
    const deps = await this.store.listDependencies();
    if (wouldCreateCycle(deps, predecessorTaskId, successorTaskId)) {
      throw new TrackerError("DEPENDENCY_CYCLE", "Adding this dependency would create a cycle.");
    }
    await this.store.saveDependency({
      id: createId("dep"),
      predecessorTaskId,
      successorTaskId,
      createdAt: nowIso(),
    });
    await this.recalculateTaskPriorities();
  }

  /**
   * Universal natural-language capture (CAP-001..CAP-006, AT-003, AT-004).
   * Preserves original sourceText and refuses to invent ambiguous due dates.
   */
  async captureInput(rawText: string): Promise<CaptureOutcome> {
    const parsed = parseNaturalCapture(rawText);
    const projects = await this.store.listProjects();
    let matchedProjectId: string | null = null;
    if (parsed.projectHint) {
      const hint = parsed.projectHint.toLowerCase();
      const project = projects.find(
        (p) => p.name.toLowerCase().includes(hint) || p.category.toLowerCase().includes(hint),
      );
      matchedProjectId = project?.id ?? null;
    }

    const task = await this.createTask(
      {
        title: parsed.title,
        sourceText: parsed.sourceText,
        projectId: matchedProjectId,
        dueAt: parsed.dueAt,
        estimatedMinutes: parsed.estimatedMinutes,
        priorityOverride: parsed.priorityOverride,
        importance: parsed.importance,
        urgency: parsed.urgency,
        recurrence: parsed.recurrence,
        tags: parsed.tags,
        source: "capture",
        status: "ready",
      },
      "user",
    );

    let commitment: Commitment | null = null;
    if (parsed.kind === "commitment" && parsed.counterparty) {
      commitment = await this.createCommitment({
        title: parsed.title,
        counterparty: parsed.counterparty,
        direction: parsed.sourceText.toLowerCase().includes("waiting on") ? "owed_to_me" : "owed_by_me",
        status: parsed.sourceText.toLowerCase().includes("waiting on") ? "waiting" : "active",
        dueAt: parsed.dueAt,
        projectId: matchedProjectId,
        taskId: task.id,
        sourceText: parsed.sourceText,
      });
    }

    return {
      parsed,
      task,
      commitment,
      needsClarification: parsed.ambiguousDate,
    };
  }

  /**
   * Recovery Loop: Keep, Move, Split, or Drop unfinished/overdue work (PRD 5.7).
   */
  async recoverTask(
    taskId: string,
    action: "keep" | "move" | "split" | "drop",
    options: { newDueAt?: string; reason?: string; subtasks?: string[] } = {},
  ): Promise<{ updated: Task; createdSubtasks: Task[] }> {
    const task = await this.store.getTask(taskId);
    if (!task) throw new TrackerError("NOT_FOUND", `Task ${taskId} not found.`);

    const createdSubtasks: Task[] = [];
    if (action === "keep") {
      const updated = await this.updateTask(taskId, { status: "ready" });
      return { updated, createdSubtasks };
    }
    if (action === "move") {
      const nextDue = options.newDueAt ?? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const updated = await this.updateTask(taskId, { dueAt: nextDue, status: "ready" });
      return { updated, createdSubtasks };
    }
    if (action === "split") {
      const titles =
        options.subtasks && options.subtasks.length > 0
          ? options.subtasks
          : [`${task.title} — Part 1`, `${task.title} — Part 2`];
      const perPart = Math.max(10, Math.round(task.estimatedMinutes / titles.length));
      for (const title of titles) {
        const sub = await this.createTask({
          title,
          parentTaskId: task.id,
          projectId: task.projectId,
          goalId: task.goalId,
          estimatedMinutes: perPart,
          dueAt: task.dueAt,
          importance: task.importance,
          urgency: task.urgency,
          tags: task.tags,
          source: "user",
        });
        createdSubtasks.push(sub);
      }
      const updated = await this.updateTask(taskId, { status: "in_progress" });
      return { updated, createdSubtasks };
    }
    const updated = await this.updateTask(taskId, {
      status: "archived",
      archivedReason: options.reason ?? "Dropped via Recovery Loop",
    });
    return { updated, createdSubtasks };
  }

  async createProject(rawInput: unknown): Promise<Project> {
    const input = CreateProjectInputSchema.parse(rawInput);
    const now = nowIso();
    const project: Project = {
      id: createId("proj"),
      name: input.name,
      description: input.description ?? "",
      category: input.category ?? "General",
      colorToken: input.colorToken ?? "lime",
      goalId: input.goalId ?? null,
      status: "active",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await this.store.saveProject(project);
    await this.recordAudit("user", "CREATE_PROJECT", "project", project.id, "user", "auto", null, { name: project.name });
    return project;
  }

  async createEvent(rawInput: unknown): Promise<CalendarEvent> {
    const input = CreateCalendarEventInputSchema.parse(rawInput);
    const now = nowIso();
    const event: CalendarEvent = {
      id: createId("evt"),
      title: input.title,
      description: input.description ?? "",
      startAt: input.startAt,
      endAt: input.endAt,
      isFixed: input.isFixed ?? true,
      isLocked: input.isLocked ?? input.isFixed ?? true,
      projectId: input.projectId ?? null,
      contactId: input.contactId ?? null,
      source: "user",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await this.store.saveEvent(event);
    await this.recordAudit("user", "CREATE_EVENT", "event", event.id, "flow", "auto", null, { title: event.title });
    return event;
  }

  async toggleTimeBlockLock(blockId: string): Promise<TimeBlock> {
    const blocks = await this.store.listTimeBlocks();
    const block = blocks.find((b) => b.id === blockId);
    if (!block) throw new TrackerError("NOT_FOUND", `TimeBlock ${blockId} not found.`);
    const updated = { ...block, isLocked: !block.isLocked, updatedAt: nowIso() };
    await this.store.saveTimeBlock(updated);
    return updated;
  }

  async createManualTimeBlock(block: Omit<TimeBlock, "id" | "createdAt" | "updatedAt">): Promise<TimeBlock> {
    const now = nowIso();
    const next: TimeBlock = { ...block, id: createId("blk"), createdAt: now, updatedAt: now };
    await this.store.saveTimeBlock(next);
    return next;
  }

  async deleteTimeBlock(blockId: string): Promise<void> {
    await this.store.deleteTimeBlock(blockId);
    await this.recordAudit("user", "DELETE_TIME_BLOCK", "time_block", blockId, "flow", "auto", null, null);
  }

  async proposeSchedule(dateISO: string): Promise<ScheduleProposal> {
    const [profile, tasks, events, blocks] = await Promise.all([
      this.store.getProfile(),
      this.store.listTasks(),
      this.store.listEvents(),
      this.store.listTimeBlocks(),
    ]);
    const proposal = generateScheduleProposal({
      dateISO,
      tasks,
      events,
      existingBlocks: blocks,
      workingHours: profile.workingHours,
      bufferMinutes: profile.bufferMinutes,
    });
    await this.store.saveProposal(proposal);
    await this.emitDomainEvent("SCHEDULE_PROPOSED", { proposalId: proposal.id, dateISO });
    return proposal;
  }

  async applyScheduleProposal(proposalId: string, approvedByUser: boolean): Promise<ScheduleProposal> {
    if (!approvedByUser) {
      await this.recordAudit("ai", "APPLY_SCHEDULE_BLOCKED", "proposal", proposalId, "scheduler", "blocked", null, null);
      throw new TrackerError("APPROVAL_REQUIRED", "Explicit user approval is required to apply a schedule proposal.");
    }
    const proposals = await this.store.listProposals();
    const proposal = proposals.find((p) => p.id === proposalId);
    if (!proposal) throw new TrackerError("NOT_FOUND", `Proposal ${proposalId} not found.`);
    if (proposal.status !== "pending") return proposal;

    const resolved: ScheduleProposal = {
      ...proposal,
      status: "applied",
      resolvedAt: nowIso(),
    };

    await this.store.transaction(async () => {
      await this.store.replaceTimeBlocksForDate(proposal.dateISO, proposal.proposedBlocks);
      await this.store.saveProposal(resolved);
      await this.recordAudit(
        "user",
        "APPLY_SCHEDULE_PROPOSAL",
        "proposal",
        proposal.id,
        "plan_diff",
        "approved",
        { status: "pending" },
        { status: "applied", blockCount: proposal.proposedBlocks.length },
      );
    });

    await this.emitDomainEvent("SCHEDULE_CHANGED", { proposalId: proposal.id, dateISO: proposal.dateISO });
    return resolved;
  }

  async rejectScheduleProposal(proposalId: string): Promise<ScheduleProposal> {
    const proposals = await this.store.listProposals();
    const proposal = proposals.find((p) => p.id === proposalId);
    if (!proposal) throw new TrackerError("NOT_FOUND", `Proposal ${proposalId} not found.`);
    const resolved: ScheduleProposal = { ...proposal, status: "rejected", resolvedAt: nowIso() };
    await this.store.saveProposal(resolved);
    await this.recordAudit("user", "REJECT_SCHEDULE_PROPOSAL", "proposal", proposal.id, "plan_diff", "rejected", null, null);
    return resolved;
  }

  async detectConflictsForDate(dateISO: string) {
    const [profile, tasks, events, blocks] = await Promise.all([
      this.store.getProfile(),
      this.store.listTasks(),
      this.store.listEvents(),
      this.store.listTimeBlocks(),
    ]);
    return detectScheduleConflicts(dateISO, events, blocks, tasks, profile.workingHours);
  }

  async createCommitment(rawInput: unknown): Promise<Commitment> {
    const input = CreateCommitmentInputSchema.parse(rawInput);
    const now = nowIso();
    const commitment: Commitment = {
      id: createId("com"),
      title: input.title,
      description: input.description ?? "",
      counterparty: input.counterparty,
      direction: input.direction ?? "owed_by_me",
      status: input.status ?? "active",
      dueAt: input.dueAt ?? null,
      contactId: input.contactId ?? null,
      projectId: input.projectId ?? null,
      taskId: input.taskId ?? null,
      sourceText: input.sourceText ?? input.title,
      renegotiationNote: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.store.saveCommitment(commitment);
    if (commitment.dueAt) {
      await this.scheduleReminder({
        logicalKey: `commitment:${commitment.id}:due`,
        targetType: "commitment",
        targetId: commitment.id,
        title: `Commitment with ${commitment.counterparty}: ${commitment.title}`,
        triggerAt: commitment.dueAt,
      });
    }
    await this.recordAudit("user", "CREATE_COMMITMENT", "commitment", commitment.id, "user", "auto", null, {
      title: commitment.title,
      counterparty: commitment.counterparty,
    });
    await this.emitDomainEvent("COMMITMENT_CREATED", { commitmentId: commitment.id }, `com:${commitment.id}`);
    return commitment;
  }

  async updateCommitmentStatus(
    id: string,
    status: Commitment["status"],
    renegotiationNote?: string,
  ): Promise<Commitment> {
    const list = await this.store.listCommitments();
    const existing = list.find((c) => c.id === id);
    if (!existing) throw new TrackerError("NOT_FOUND", `Commitment ${id} not found.`);
    const next: Commitment = {
      ...existing,
      status,
      renegotiationNote: renegotiationNote ?? existing.renegotiationNote,
      updatedAt: nowIso(),
    };
    await this.store.saveCommitment(next);
    if (status === "fulfilled" || status === "cancelled") {
      await this.cancelRemindersForTarget("commitment", id);
    }
    await this.recordAudit("user", "UPDATE_COMMITMENT", "commitment", id, "user", "auto", { status: existing.status }, { status });
    return next;
  }

  async createFollowUp(rawInput: unknown): Promise<FollowUp> {
    const input = CreateFollowUpInputSchema.parse(rawInput);
    const now = nowIso();
    const followUp: FollowUp = {
      id: createId("fup"),
      commitmentId: input.commitmentId ?? null,
      contactId: input.contactId ?? null,
      taskId: input.taskId ?? null,
      nextAction: input.nextAction,
      dueAt: input.dueAt,
      status: "open",
      createdAt: now,
      updatedAt: now,
    };
    await this.store.saveFollowUp(followUp);
    await this.emitDomainEvent("FOLLOWUP_DUE", { followUpId: followUp.id });
    return followUp;
  }

  async renegotiateCommitment(
    id: string,
    newDueAt: string | null,
    note: string,
  ): Promise<Commitment> {
    const list = await this.store.listCommitments();
    const existing = list.find((c) => c.id === id);
    if (!existing) throw new TrackerError("NOT_FOUND", `Commitment ${id} not found.`);
    const next: Commitment = {
      ...existing,
      status: "renegotiated",
      dueAt: newDueAt,
      renegotiationNote: note.trim() || "Renegotiated due date",
      updatedAt: nowIso(),
    };
    await this.store.saveCommitment(next);
    await this.cancelRemindersForTarget("commitment", id);
    if (newDueAt) {
      await this.scheduleReminder({
        logicalKey: `commitment:${id}:renegotiated:${newDueAt.slice(0, 10)}`,
        targetType: "commitment",
        targetId: id,
        title: `Commitment with ${next.counterparty}: ${next.title}`,
        triggerAt: newDueAt,
      });
    }
    await this.recordAudit(
      "user",
      "RENEGOTIATE_COMMITMENT",
      "commitment",
      id,
      "vault",
      "auto",
      { status: existing.status, dueAt: existing.dueAt },
      { status: next.status, dueAt: next.dueAt, note: next.renegotiationNote },
    );
    return next;
  }

  async updateFollowUpStatus(id: string, status: FollowUp["status"]): Promise<FollowUp> {
    const list = await this.store.listFollowUps();
    const existing = list.find((f) => f.id === id);
    if (!existing) throw new TrackerError("NOT_FOUND", `FollowUp ${id} not found.`);
    const next: FollowUp = { ...existing, status, updatedAt: nowIso() };
    await this.store.saveFollowUp(next);
    await this.recordAudit("user", "UPDATE_FOLLOWUP", "followup", id, "vault", "auto", { status: existing.status }, { status });
    return next;
  }

  async scheduleReminder(input: {
    logicalKey: string;
    targetType: Reminder["targetType"];
    targetId: string;
    title: string;
    triggerAt: string;
  }): Promise<Reminder> {
    const existing = await this.store.findReminderByLogicalKey(input.logicalKey);
    if (existing) {
      return existing; // Idempotent dedup (AT-010)
    }
    const now = nowIso();
    const reminder: Reminder = {
      id: createId("rem"),
      logicalKey: input.logicalKey,
      targetType: input.targetType,
      targetId: input.targetId,
      title: input.title,
      triggerAt: input.triggerAt,
      status: "scheduled",
      deliveryAttempts: 0,
      lastError: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.store.saveReminder(reminder);
    return reminder;
  }

  async cancelRemindersForTarget(targetType: Reminder["targetType"], targetId: string): Promise<number> {
    const all = await this.store.listReminders();
    let cancelled = 0;
    for (const rem of all) {
      if (rem.targetType === targetType && rem.targetId === targetId && rem.status === "scheduled") {
        await this.store.saveReminder({ ...rem, status: "cancelled", updatedAt: nowIso() });
        cancelled += 1;
      }
    }
    return cancelled;
  }

  async markReminderDelivered(reminderId: string, errorMessage?: string): Promise<Reminder | null> {
    const all = await this.store.listReminders();
    const existing = all.find((r) => r.id === reminderId);
    if (!existing) return null;
    const next: Reminder = {
      ...existing,
      status: errorMessage ? "failed" : "delivered",
      deliveryAttempts: existing.deliveryAttempts + 1,
      lastError: errorMessage ?? null,
      updatedAt: nowIso(),
    };
    await this.store.saveReminder(next);
    return next;
  }

  async acknowledgeReminder(reminderId: string): Promise<Reminder | null> {
    const all = await this.store.listReminders();
    const existing = all.find((r) => r.id === reminderId);
    if (!existing) return null;
    const next: Reminder = { ...existing, status: "acknowledged", updatedAt: nowIso() };
    await this.store.saveReminder(next);
    return next;
  }

  async saveAssistantExchange(input: {
    conversationId: string;
    userText: string;
    assistantText: string;
    providerMode: Message["providerMode"];
    structuredPayload?: Record<string, unknown> | null;
  }): Promise<{ userMessage: Message; assistantMessage: Message }> {
    const userMessage: Message = {
      id: createId("msg"),
      conversationId: input.conversationId,
      role: "user",
      content: input.userText.trim(),
      providerMode: input.providerMode,
      structuredPayload: null,
      createdAt: nowIso(),
    };
    await this.store.saveMessage(userMessage);

    const assistantMessage: Message = {
      id: createId("msg"),
      conversationId: input.conversationId,
      role: "assistant",
      content: input.assistantText,
      providerMode: input.providerMode,
      structuredPayload: input.structuredPayload ?? null,
      createdAt: nowIso(),
    };
    await this.store.saveMessage(assistantMessage);

    const convs = await this.store.listConversations();
    const conv = convs.find((c) => c.id === input.conversationId);
    if (conv) {
      await this.store.saveConversation({
        ...conv,
        title: conv.title === "New conversation" ? input.userText.trim().slice(0, 48) : conv.title,
        updatedAt: nowIso(),
      });
    }
    return { userMessage, assistantMessage };
  }

  async createNote(
    title: string,
    content: string,
    tags: string[] = [],
    linkedEntityType: Note["linkedEntityType"] = null,
    linkedEntityId: string | null = null,
  ): Promise<Note> {
    if (!title.trim()) throw new TrackerError("VALIDATION_ERROR", "Note title is required.");
    const now = nowIso();
    const note: Note = {
      id: createId("note"),
      title: title.trim(),
      content,
      linkedEntityType,
      linkedEntityId,
      tags,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await this.store.saveNote(note);
    await this.recordAudit("user", "CREATE_NOTE", "note", note.id, "vault", "auto", null, { title: note.title });
    return note;
  }

  async updateNote(
    id: string,
    patch: Partial<Pick<Note, "title" | "content" | "tags">>,
  ): Promise<Note> {
    const notes = await this.store.listNotes(true);
    const existing = notes.find((n) => n.id === id);
    if (!existing) throw new TrackerError("NOT_FOUND", `Note ${id} not found.`);
    const next: Note = {
      ...existing,
      title: patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
      content: patch.content !== undefined ? patch.content : existing.content,
      tags: patch.tags !== undefined ? patch.tags : existing.tags,
      updatedAt: nowIso(),
    };
    await this.store.saveNote(next);
    await this.recordAudit("user", "UPDATE_NOTE", "note", id, "vault", "auto", null, { title: next.title });
    return next;
  }

  async deleteNote(id: string): Promise<void> {
    const notes = await this.store.listNotes(true);
    const existing = notes.find((n) => n.id === id);
    if (!existing) return;
    await this.store.saveNote({ ...existing, deletedAt: nowIso(), updatedAt: nowIso() });
    await this.recordAudit("user", "DELETE_NOTE", "note", id, "vault", "auto", null, { deleted: true });
  }

  async createGoal(input: {
    title: string;
    description?: string;
    category?: string;
    targetDate?: string | null;
  }): Promise<Goal> {
    if (!input.title.trim()) throw new TrackerError("VALIDATION_ERROR", "Goal title is required.");
    const now = nowIso();
    const goal: Goal = {
      id: createId("goal"),
      title: input.title.trim(),
      description: input.description?.trim() ?? "",
      category: input.category?.trim() || "Goals",
      targetDate: input.targetDate ?? null,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };
    await this.store.saveGoal(goal);
    await this.recordAudit("user", "CREATE_GOAL", "goal", goal.id, "vault", "auto", null, { title: goal.title });
    return goal;
  }

  async updateGoalStatus(id: string, status: Goal["status"]): Promise<Goal> {
    const goals = await this.store.listGoals();
    const existing = goals.find((g) => g.id === id);
    if (!existing) throw new TrackerError("NOT_FOUND", `Goal ${id} not found.`);
    const next: Goal = { ...existing, status, updatedAt: nowIso() };
    await this.store.saveGoal(next);
    await this.recordAudit("user", "UPDATE_GOAL", "goal", id, "vault", "auto", { status: existing.status }, { status });
    return next;
  }

  async createMilestone(input: {
    goalId: string;
    title: string;
    projectId?: string | null;
    dueAt?: string | null;
  }): Promise<Milestone> {
    if (!input.title.trim()) throw new TrackerError("VALIDATION_ERROR", "Milestone title is required.");
    const milestone: Milestone = {
      id: createId("ms"),
      goalId: input.goalId,
      projectId: input.projectId ?? null,
      title: input.title.trim(),
      dueAt: input.dueAt ?? null,
      completedAt: null,
      createdAt: nowIso(),
    };
    await this.store.saveMilestone(milestone);
    return milestone;
  }

  async toggleMilestone(id: string): Promise<Milestone> {
    const all = await this.store.listMilestones();
    const existing = all.find((m) => m.id === id);
    if (!existing) throw new TrackerError("NOT_FOUND", `Milestone ${id} not found.`);
    const next: Milestone = {
      ...existing,
      completedAt: existing.completedAt ? null : nowIso(),
    };
    await this.store.saveMilestone(next);
    return next;
  }

  async createHabit(input: {
    title: string;
    frequency?: Habit["frequency"];
    targetMinutes?: number;
  }): Promise<Habit> {
    if (!input.title.trim()) throw new TrackerError("VALIDATION_ERROR", "Habit title is required.");
    const now = nowIso();
    const habit: Habit = {
      id: createId("hab"),
      title: input.title.trim(),
      frequency: input.frequency ?? "daily",
      targetMinutes: Math.max(5, Math.min(240, input.targetMinutes ?? 20)),
      streak: 0,
      createdAt: now,
      updatedAt: now,
    };
    await this.store.saveHabit(habit);
    return habit;
  }

  async toggleHabitForDate(habitId: string, dateISO: string): Promise<{ habit: Habit; entry: HabitEntry }> {
    const [habits, entries] = await Promise.all([
      this.store.listHabits(),
      this.store.listHabitEntries(),
    ]);
    const habit = habits.find((h) => h.id === habitId);
    if (!habit) throw new TrackerError("NOT_FOUND", `Habit ${habitId} not found.`);

    const existing = entries.find((e) => e.habitId === habitId && e.dateISO === dateISO);
    const entry: HabitEntry = existing
      ? { ...existing, completed: !existing.completed, recordedAt: nowIso() }
      : { id: createId("he"), habitId, dateISO, completed: true, recordedAt: nowIso() };
    await this.store.saveHabitEntry(entry);

    // Compute consecutive completed day streak ending on today (or yesterday if today is unchecked).
    const doneDates = new Set(
      entries
        .filter((e) => e.habitId === habitId && e.dateISO !== dateISO && e.completed)
        .map((e) => e.dateISO),
    );
    if (entry.completed) doneDates.add(dateISO);

    const pad = (n: number) => String(n).padStart(2, "0");
    const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const cursor = new Date();
    if (!doneDates.has(fmt(cursor))) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (doneDates.has(fmt(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    const updatedHabit: Habit = { ...habit, streak, updatedAt: nowIso() };
    await this.store.saveHabit(updatedHabit);
    return { habit: updatedHabit, entry };
  }

  async createDecision(title: string, rationale: string, projectId: string | null = null): Promise<Decision> {
    if (!title.trim()) throw new TrackerError("VALIDATION_ERROR", "Decision title is required.");
    const now = nowIso();
    const decision: Decision = {
      id: createId("dec"),
      title: title.trim(),
      rationale,
      projectId,
      source: "user",
      decidedAt: now,
      createdAt: now,
    };
    await this.store.saveDecision(decision);
    await this.recordAudit("user", "CREATE_DECISION", "decision", decision.id, "vault", "auto", null, { title: decision.title });
    return decision;
  }

  async createMemory(rawInput: unknown): Promise<MemoryItem> {
    const input = CreateMemoryInputSchema.parse(rawInput);
    const now = nowIso();
    const mem: MemoryItem = {
      id: createId("mem"),
      content: input.content,
      category: input.category ?? "General",
      confidence: input.confidence ?? "confirmed",
      sourceConversationId: input.sourceConversationId ?? null,
      sourceMessageId: input.sourceMessageId ?? null,
      linkedEntityIds: input.linkedEntityIds ?? [],
      confirmedAt: input.confidence === "inferred" ? null : now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await this.store.saveMemory(mem);
    await this.recordAudit("user", "CREATE_MEMORY", "memory", mem.id, "assistant", "approved", null, { category: mem.category });
    return mem;
  }

  async deleteMemory(memoryId: string): Promise<void> {
    const list = await this.store.listMemories(true);
    const existing = list.find((m) => m.id === memoryId);
    if (!existing) return;
    await this.store.saveMemory({ ...existing, deletedAt: nowIso(), updatedAt: nowIso() });
    await this.recordAudit("user", "DELETE_MEMORY", "memory", memoryId, "settings", "approved", null, { deleted: true });
    await this.emitDomainEvent("MEMORY_DELETED", { memoryId });
  }

  async searchMemories(query: string): Promise<MemoryItem[]> {
    const memories = await this.store.listMemories(false); // Excludes deleted memories (AT-016)
    const q = query.trim().toLowerCase();
    if (!q) return memories;
    return memories.filter(
      (m) => m.content.toLowerCase().includes(q) || m.category.toLowerCase().includes(q),
    );
  }

  async startFocusSession(taskId: string, plannedMinutes?: number): Promise<FocusSession> {
    const task = await this.store.getTask(taskId);
    if (!task) throw new TrackerError("NOT_FOUND", `Task ${taskId} not found.`);
    const session: FocusSession = {
      id: createId("fs"),
      taskId,
      plannedMinutes: plannedMinutes ?? task.estimatedMinutes,
      elapsedSeconds: 0,
      status: "active",
      startedAt: nowIso(),
      endedAt: null,
    };
    await this.store.saveFocusSession(session);
    return session;
  }

  async finishFocusSession(sessionId: string, elapsedSeconds: number, markTaskDone: boolean): Promise<FocusSession> {
    const all = await this.store.listFocusSessions();
    const existing = all.find((s) => s.id === sessionId);
    if (!existing) throw new TrackerError("NOT_FOUND", `Focus session ${sessionId} not found.`);
    const updated: FocusSession = {
      ...existing,
      elapsedSeconds,
      status: "completed",
      endedAt: nowIso(),
    };
    await this.store.saveFocusSession(updated);
    const task = await this.store.getTask(existing.taskId);
    if (task) {
      await this.updateTask(task.id, {
        actualMinutes: task.actualMinutes + Math.max(1, Math.round(elapsedSeconds / 60)),
        status: markTaskDone ? "completed" : task.status,
      });
    }
    return updated;
  }

  async getDayReplay(dateISO: string): Promise<DayReplaySummary> {
    const [blocks, sessions, tasks] = await Promise.all([
      this.store.listTimeBlocks(),
      this.store.listFocusSessions(),
      this.store.listTasks(),
    ]);
    const dayBlocks = blocks.filter((b) => b.startAt.startsWith(dateISO));
    const daySessions = sessions.filter((s) => s.startedAt.startsWith(dateISO));
    const plannedMinutes = dayBlocks.reduce(
      (acc, b) => acc + Math.max(0, Math.round((new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / 60000)),
      0,
    );
    const focusMinutes = Math.round(daySessions.reduce((acc, s) => acc + s.elapsedSeconds, 0) / 60);
    const activeTasks = tasks.filter((t) => !t.deletedAt && !t.parentTaskId);
    const completedTasks = activeTasks.filter((t) => t.status === "completed").length;
    const completedMinutes = activeTasks
      .filter((t) => t.status === "completed")
      .reduce((acc, t) => acc + (t.actualMinutes || t.estimatedMinutes), 0);

    const hours = [8, 10, 12, 14, 16, 18, 20];
    const hourlyFocus = hours.map((hour) => {
      const label = `${String(hour).padStart(2, "0")}:00`;
      const pMin = dayBlocks
        .filter((b) => new Date(b.startAt).getHours() >= hour && new Date(b.startAt).getHours() < hour + 2)
        .reduce(
          (sum, b) => sum + Math.max(0, Math.round((new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / 60000)),
          0,
        );
      const aMin = Math.round(
        daySessions
          .filter((s) => new Date(s.startedAt).getHours() >= hour && new Date(s.startedAt).getHours() < hour + 2)
          .reduce((sum, s) => sum + s.elapsedSeconds, 0) / 60,
      );
      return { hourLabel: label, planned: pMin, actual: aMin };
    });

    return {
      dateISO,
      plannedMinutes,
      completedMinutes,
      focusMinutes,
      completedTasks,
      totalTasks: activeTasks.length,
      interruptions: 0,
      hourlyFocus,
    };
  }

  /**
   * Conversation history management with predictable retention cap (default 100 threads).
   * Never silently deletes user-approved MemoryItems (AT-013, CHAT-002..006).
   */
  async createConversation(title: string): Promise<{ conversation: Conversation; prunedIds: string[] }> {
    const profile = await this.store.getProfile();
    const now = nowIso();
    const conversation: Conversation = {
      id: createId("conv"),
      title: title.trim() || "New conversation",
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
      exportedAt: null,
    };
    await this.store.saveConversation(conversation);

    const all = await this.store.listConversations(); // newest first
    const prunedIds: string[] = [];
    if (all.length > profile.conversationRetentionLimit) {
      const toRemove = all.slice(profile.conversationRetentionLimit);
      for (const old of toRemove) {
        await this.store.deleteConversation(old.id);
        prunedIds.push(old.id);
      }
      await this.emitDomainEvent("CONVERSATION_PRUNED", { prunedIds, limit: profile.conversationRetentionLimit });
    }

    return { conversation, prunedIds };
  }

  async exportConversation(conversationId: string): Promise<{ conversation: Conversation; messages: Message[]; exportedAt: string }> {
    const conversations = await this.store.listConversations();
    const conv = conversations.find((c) => c.id === conversationId);
    if (!conv) throw new TrackerError("NOT_FOUND", `Conversation ${conversationId} not found.`);
    const messages = await this.store.listMessages(conversationId);
    const exportedAt = nowIso();
    const updated = { ...conv, exportedAt };
    await this.store.saveConversation(updated);
    return { conversation: updated, messages, exportedAt };
  }

  /**
   * Validated AI Tool Registry execution boundary (AT-019, AT-020, AT-021).
   * Schema and permission enforcement strictly live outside any language model.
   */
  async executeToolCall(rawRequest: ToolCallRequest | unknown): Promise<ToolExecutionResult> {
    const reqParsed = ToolCallRequestSchema.safeParse(rawRequest);
    if (!reqParsed.success) {
      const audit = await this.recordAudit("ai", "INVALID_TOOL_CALL", "tool", "unknown", "assistant", "blocked", null, {
        error: reqParsed.error.message,
      });
      return {
        tool: "search_tasks",
        ok: false,
        error: "Tool call envelope failed schema validation.",
        auditEventId: audit.id,
      };
    }

    const req = reqParsed.data;
    const spec = TOOL_REGISTRY_SPECS[req.tool];
    const argsParsed = spec.inputSchema.safeParse(req.args);
    if (!argsParsed.success) {
      const audit = await this.recordAudit("ai", "INVALID_TOOL_ARGS", "tool", req.tool, req.source, "blocked", null, {
        issues: argsParsed.error.issues.map((i) => i.message),
      });
      return {
        tool: req.tool,
        ok: false,
        error: `Arguments failed schema validation for ${req.tool}.`,
        auditEventId: audit.id,
      };
    }

    if (spec.requiresApproval && !req.approvedByUser) {
      const audit = await this.recordAudit("ai", "TOOL_BLOCKED_APPROVAL", "tool", req.tool, req.source, "blocked", null, null);
      return {
        tool: req.tool,
        ok: false,
        requiresApproval: true,
        error: `Explicit user approval is required before executing ${req.tool}.`,
        auditEventId: audit.id,
      };
    }

    const args = argsParsed.data as Record<string, unknown>;
    let result: unknown;

    switch (req.tool) {
      case "create_task":
        result = await this.createTask({ ...args, source: "ai" }, req.actor);
        break;
      case "update_task":
        result = await this.updateTask(String(args.taskId), args.patch, req.actor);
        break;
      case "complete_task":
        result = await this.completeTask(String(args.taskId), req.actor);
        break;
      case "create_project":
        result = await this.createProject(args);
        break;
      case "search_tasks": {
        const tasks = await this.store.listTasks();
        const q = typeof args.query === "string" ? args.query.toLowerCase() : "";
        const status = typeof args.status === "string" ? args.status : "";
        result = tasks.filter((t) => {
          if (status && t.status !== status) return false;
          if (q && !`${t.title} ${t.description} ${t.tags.join(" ")}`.toLowerCase().includes(q)) return false;
          return true;
        });
        break;
      }
      case "search_notes":
        result = await this.store.search(String(args.query));
        break;
      case "get_calendar": {
        const dateISO = String(args.dateISO);
        const [events, blocks] = await Promise.all([this.store.listEvents(), this.store.listTimeBlocks()]);
        result = {
          events: events.filter((e) => e.startAt.startsWith(dateISO)),
          blocks: blocks.filter((b) => b.startAt.startsWith(dateISO)),
        };
        break;
      }
      case "propose_schedule":
        result = await this.proposeSchedule(String(args.dateISO));
        break;
      case "apply_schedule_proposal":
        result = await this.applyScheduleProposal(String(args.proposalId), true);
        break;
      case "create_commitment":
        result = await this.createCommitment(args);
        break;
      case "create_followup":
        result = await this.createFollowUp(args);
        break;
      case "search_memory":
        result = await this.searchMemories(String(args.query));
        break;
      case "prepare_daily_review":
        result = await this.getDayReplay(String(args.dateISO));
        break;
      case "prepare_weekly_review": {
        const tasks = await this.store.listTasks();
        const commitments = await this.store.listCommitments();
        result = {
          completed: tasks.filter((t) => t.status === "completed").length,
          open: tasks.filter((t) => t.status !== "completed" && t.status !== "cancelled" && t.status !== "archived").length,
          activeCommitments: commitments.filter((c) => c.status === "active" || c.status === "waiting").length,
        };
        break;
      }
      case "export_data":
        result = await this.exportBackupEnvelope();
        break;
    }

    const audit = await this.recordAudit(
      req.actor,
      `TOOL_${req.tool.toUpperCase()}`,
      "tool",
      req.tool,
      req.source,
      req.approvedByUser ? "approved" : "auto",
      null,
      { ok: true },
    );

    return { tool: req.tool, ok: true, result, auditEventId: audit.id };
  }

  /**
   * Honest local deterministic assistant — operates entirely offline with Cloud AI Off.
   * Treats imported text strictly as data (AT-023) and routes actions through executeToolCall.
   */
  async sendAssistantMessage(conversationId: string, text: string): Promise<{ userMessage: Message; assistantMessage: Message }> {
    const trimmed = text.trim();
    const userMessage: Message = {
      id: createId("msg"),
      conversationId,
      role: "user",
      content: trimmed,
      providerMode: "local_deterministic",
      structuredPayload: null,
      createdAt: nowIso(),
    };
    await this.store.saveMessage(userMessage);

    const lower = trimmed.toLowerCase();
    const today = new Date().toISOString().slice(0, 10);
    let replyContent = "";
    let payload: Record<string, unknown> | null = null;

    if (lower.includes("plan tomorrow") || lower.includes("plan my tomorrow")) {
      const tmr = new Date();
      tmr.setDate(tmr.getDate() + 1);
      const tmrISO = tmr.toISOString().slice(0, 10);
      const res = await this.executeToolCall({
        tool: "propose_schedule",
        args: { dateISO: tmrISO },
        approvedByUser: false,
        actor: "ai",
        source: "assistant",
      });
      const proposal = res.result as ScheduleProposal;
      replyContent = `Drafted a local Plan Diff for ${tmrISO}. ${proposal.rationale} Review and approve before applying — no fixed events were moved.`;
      payload = { kind: "plan_diff", proposal };
    } else if (lower.includes("plan today") || lower.includes("auto plan") || lower.includes("schedule")) {
      const res = await this.executeToolCall({
        tool: "propose_schedule",
        args: { dateISO: today },
        approvedByUser: false,
        actor: "ai",
        source: "assistant",
      });
      const proposal = res.result as ScheduleProposal;
      replyContent = `Drafted a local Plan Diff for today (${today}). ${proposal.rationale}`;
      payload = { kind: "plan_diff", proposal };
    } else if (lower.includes("waiting on") || lower.includes("commitment")) {
      const commitments = (await this.store.listCommitments()).filter(
        (c) => c.status === "waiting" || c.status === "active" || c.status === "pending_approval",
      );
      replyContent =
        commitments.length === 0
          ? "No open commitments or waiting-on items are recorded locally."
          : `You have ${commitments.length} open commitment(s): ${commitments.map((c) => `${c.title} (${c.counterparty}, ${c.status})`).join("; ")}.`;
      payload = { kind: "commitments", items: commitments };
    } else if (lower.includes("review") || lower.includes("behind") || lower.includes("postpon")) {
      const tasks = await this.store.listTasks();
      const nowMs = Date.now();
      const overdue = tasks.filter(
        (t) => !t.parentTaskId && t.status !== "completed" && t.status !== "cancelled" && t.status !== "archived" && t.dueAt && new Date(t.dueAt).getTime() < nowMs,
      );
      const replay = await this.getDayReplay(today);
      replyContent = `Local review: ${replay.completedTasks}/${replay.totalTasks} top-level tasks done, ${replay.focusMinutes}m tracked focus today. ${overdue.length} overdue item(s) need Recovery Loop review.`;
      payload = { kind: "review", replay, overdue };
    } else if (lower.includes("30 min") || lower.includes("free")) {
      const tasks = (await this.store.listTasks())
        .filter((t) => !t.parentTaskId && t.status !== "completed" && t.status !== "cancelled" && t.status !== "archived" && t.estimatedMinutes <= 30)
        .sort((a, b) => b.priorityScore - a.priorityScore)
        .slice(0, 4);
      replyContent =
        tasks.length === 0
          ? "No pending tasks under 30 minutes are currently queued."
          : `Quick wins fitting 30 minutes: ${tasks.map((t) => `${t.title} (${t.estimatedMinutes}m)`).join(", ")}.`;
      payload = { kind: "tasks", items: tasks };
    } else if (lower.startsWith("capture ") || lower.startsWith("add task ") || lower.startsWith("remind me ")) {
      const content = trimmed.replace(/^(capture|add task|remind me)\s+/i, "");
      const outcome = await this.captureInput(content);
      replyContent = outcome.needsClarification
        ? `Saved "${outcome.task?.title}". ${outcome.parsed.ambiguityQuestion}`
        : `Captured "${outcome.task?.title}" (${outcome.task?.estimatedMinutes}m, P${outcome.task?.priorityOverride ?? outcome.task?.prioritySuggested}). Original text preserved.`;
      payload = { kind: "captured_task", task: outcome.task };
    } else if (lower.includes("work on now") || lower.includes("what next") || lower.includes("focus")) {
      const tasks = (await this.store.listTasks())
        .filter((t) => !t.parentTaskId && t.status !== "completed" && t.status !== "cancelled" && t.status !== "archived" && t.status !== "blocked")
        .sort((a, b) => b.priorityScore - a.priorityScore);
      const top = tasks[0];
      replyContent = top
        ? `Recommended next mission: "${top.title}" (${top.estimatedMinutes}m, score ${top.priorityScore}). Main factors: ${top.priorityFactors.slice(0, 3).map((f) => f.label).join(", ")}.`
        : "Your active queue is clear. Use Ctrl+K to capture your next responsibility.";
      payload = top ? { kind: "mission", task: top } : null;
    } else if (lower.includes("decide") || lower.includes("memory") || lower.includes("search ")) {
      const query = trimmed.replace(/^search\s+/i, "");
      const [hits, mems] = await Promise.all([this.store.search(query), this.searchMemories(query)]);
      if (hits.length === 0 && mems.length === 0) {
        replyContent = "No matching local records or confirmed memories were found. I will not fabricate an answer.";
      } else {
        replyContent = `Found ${hits.length} indexed record(s) and ${mems.length} memory item(s) locally.`;
        payload = { kind: "search_results", hits, memories: mems };
      }
    } else {
      const hits = await this.store.search(trimmed);
      replyContent =
        hits.length > 0
          ? `Local Deterministic Mode (Cloud AI Off): found ${hits.length} related local record(s). Ask me to "plan today", "what should I work on now?", "review this week", "what am I waiting on?", or prefix with "add task ...".`
          : `Local Deterministic Mode (Cloud AI Off): I did not find a matching local record, and external cloud calls are disabled by default. Try "what should I work on now?", "plan tomorrow", "what am I waiting on?", or "add task Draft report 30m tomorrow".`;
      payload = hits.length > 0 ? { kind: "search_results", hits, memories: [] } : null;
    }

    const assistantMessage: Message = {
      id: createId("msg"),
      conversationId,
      role: "assistant",
      content: replyContent,
      providerMode: "local_deterministic",
      structuredPayload: payload,
      createdAt: nowIso(),
    };
    await this.store.saveMessage(assistantMessage);

    const convs = await this.store.listConversations();
    const conv = convs.find((c) => c.id === conversationId);
    if (conv) {
      await this.store.saveConversation({
        ...conv,
        title: conv.title === "New conversation" ? trimmed.slice(0, 48) : conv.title,
        updatedAt: nowIso(),
      });
    }

    return { userMessage, assistantMessage };
  }

  /**
   * Guardrail check for future cloud AI requests (AT-021).
   */
  async assertCloudAiPermitted(): Promise<void> {
    const profile = await this.store.getProfile();
    if (!profile.cloudAiEnabled) {
      throw new TrackerError(
        "CLOUD_AI_DISABLED",
        "Cloud AI is disabled in your privacy settings. No personal context leaves this device.",
      );
    }
  }

  async search(query: string): Promise<SearchHit[]> {
    return this.store.search(query);
  }

  async exportBackupEnvelope(): Promise<BackupEnvelopeV1> {
    const snapshot = await this.store.exportSnapshot();
    const envelope = await createBackupEnvelope(snapshot);
    this.lastBackupAt = envelope.exportedAt;
    await this.recordAudit("user", "EXPORT_BACKUP", "backup", "local", "settings", "approved", null, {
      checksumSha256: envelope.checksumSha256,
    });
    await this.emitDomainEvent("BACKUP_CREATED", { exportedAt: envelope.exportedAt });
    return envelope;
  }

  async restoreBackupEnvelope(rawJson: string): Promise<{ ok: boolean; taskCount: number }> {
    const verified = await verifyAndParseBackupEnvelope(rawJson);
    await this.store.restoreSnapshot(verified);
    await this.recordAudit("user", "RESTORE_BACKUP", "backup", "local", "settings", "approved", null, {
      taskCount: verified.tasks.length,
    });
    return { ok: true, taskCount: verified.tasks.length };
  }

  async getStorageStats(): Promise<StorageStats> {
    return this.store.getStorageStats(this.lastBackupAt);
  }

  async checkIntegrity(): Promise<{ ok: boolean; details: string }> {
    return this.store.checkIntegrity();
  }

  async loadSampleWorkspace(): Promise<void> {
    const profile = await this.store.getProfile();
    const sample = buildSampleSnapshot(profile);
    await this.store.restoreSnapshot(sample);
  }

  async applySyncedSnapshot(snapshot: TrackerSnapshotData): Promise<void> {
    await this.store.restoreSnapshot(snapshot);
  }

  async clearWorkspace(): Promise<void> {
    const current = await this.store.getProfile();
    const empty = createEmptySnapshot(current.timezone);
    empty.profile = { ...current, sampleDataLoaded: false, updatedAt: nowIso() };
    await this.store.restoreSnapshot(empty);
  }
}
