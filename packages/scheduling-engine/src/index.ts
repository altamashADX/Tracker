import {
  createId,
  effectivePriority,
  nowIso,
  type CalendarEvent,
  type PlanDiffItem,
  type ScheduleConflict,
  type ScheduleProposal,
  type Task,
  type TimeBlock,
  type WorkingHours,
} from "@tracker/domain";

interface Interval {
  startMs: number;
  endMs: number;
  label: string;
  id: string;
  isLocked: boolean;
}

function parseDateWindow(dateISO: string, workingHours: WorkingHours): { dayStartMs: number; dayEndMs: number } {
  const [y, m, d] = dateISO.split("-").map(Number);
  const start = new Date(y!, (m ?? 1) - 1, d!, Math.floor(workingHours.startMinute / 60), workingHours.startMinute % 60, 0, 0);
  const end = new Date(y!, (m ?? 1) - 1, d!, Math.floor(workingHours.endMinute / 60), workingHours.endMinute % 60, 0, 0);
  return { dayStartMs: start.getTime(), dayEndMs: end.getTime() };
}

function sameLocalDate(iso: string, dateISO: string): boolean {
  if (iso.startsWith(dateISO)) return true;
  const dt = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}` === dateISO;
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function detectScheduleConflicts(
  dateISO: string,
  events: CalendarEvent[],
  blocks: TimeBlock[],
  tasks: Task[],
  workingHours: WorkingHours,
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const { dayStartMs, dayEndMs } = parseDateWindow(dateISO, workingHours);

  const items: Array<{ id: string; label: string; startMs: number; endMs: number }> = [];

  for (const ev of events) {
    if (ev.deletedAt || !sameLocalDate(ev.startAt, dateISO)) continue;
    items.push({ id: ev.id, label: ev.title, startMs: new Date(ev.startAt).getTime(), endMs: new Date(ev.endAt).getTime() });
  }
  for (const blk of blocks) {
    if (!sameLocalDate(blk.startAt, dateISO)) continue;
    const startMs = new Date(blk.startAt).getTime();
    const endMs = new Date(blk.endAt).getTime();
    items.push({ id: blk.id, label: blk.title, startMs, endMs });

    if (startMs < dayStartMs || endMs > dayEndMs) {
      conflicts.push({
        id: createId("cnf"),
        kind: "outside_working_hours",
        message: `"${blk.title}" extends outside your configured working hours.`,
        entityIds: [blk.id],
      });
    }

    if (blk.taskId) {
      const task = taskById.get(blk.taskId);
      if (task?.dueAt && endMs > new Date(task.dueAt).getTime()) {
        conflicts.push({
          id: createId("cnf"),
          kind: "after_deadline",
          message: `"${task.title}" finishes after its deadline.`,
          entityIds: [blk.id, task.id],
        });
      }
    }
  }

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]!;
      const b = items[j]!;
      if (overlaps(a.startMs, a.endMs, b.startMs, b.endMs)) {
        conflicts.push({
          id: createId("cnf"),
          kind: "overlap",
          message: `"${a.label}" overlaps with "${b.label}".`,
          entityIds: [a.id, b.id],
        });
      }
    }
  }

  return conflicts;
}

export interface ProposeScheduleInput {
  dateISO: string;
  tasks: Task[];
  events: CalendarEvent[];
  existingBlocks: TimeBlock[];
  workingHours: WorkingHours;
  bufferMinutes: number;
}

/**
 * Deterministic scheduling engine.
 * Guarantees:
 * - Fixed events and user-locked time blocks are NEVER moved (SCH-006 / AT-007).
 * - Tasks are never placed beyond their deadline unless already locked.
 * - Insufficient capacity is explicitly reported (SCH-007).
 * - Produces a before-and-after Plan Diff (SCH-008 / AT-008).
 */
export function generateScheduleProposal(input: ProposeScheduleInput): ScheduleProposal {
  const { dateISO, tasks, events, existingBlocks, workingHours, bufferMinutes } = input;
  const { dayStartMs, dayEndMs } = parseDateWindow(dateISO, workingHours);
  const bufferMs = bufferMinutes * 60 * 1000;

  const prevBlockByTaskId = new Map<string, TimeBlock>();
  for (const blk of existingBlocks) {
    if (blk.taskId && sameLocalDate(blk.startAt, dateISO)) {
      prevBlockByTaskId.set(blk.taskId, blk);
    }
  }

  const fixedIntervals: Interval[] = [];
  const lockedBlocks: TimeBlock[] = [];

  for (const ev of events) {
    if (ev.deletedAt || !sameLocalDate(ev.startAt, dateISO)) continue;
    if (ev.isFixed || ev.isLocked) {
      fixedIntervals.push({
        id: ev.id,
        label: ev.title,
        startMs: new Date(ev.startAt).getTime(),
        endMs: new Date(ev.endAt).getTime(),
        isLocked: true,
      });
    }
  }

  for (const blk of existingBlocks) {
    if (!sameLocalDate(blk.startAt, dateISO)) continue;
    if (blk.isLocked) {
      lockedBlocks.push(blk);
      fixedIntervals.push({
        id: blk.id,
        label: blk.title,
        startMs: new Date(blk.startAt).getTime(),
        endMs: new Date(blk.endAt).getTime(),
        isLocked: true,
      });
    }
  }

  // Sort busy intervals and build free slots within working hours.
  fixedIntervals.sort((a, b) => a.startMs - b.startMs);
  const occupied: Array<{ startMs: number; endMs: number }> = [];
  for (const interval of fixedIntervals) {
    const startMs = Math.max(dayStartMs, interval.startMs);
    const endMs = Math.min(dayEndMs, interval.endMs);
    if (endMs <= startMs) continue;
    const prev = occupied[occupied.length - 1];
    if (prev && startMs <= prev.endMs) {
      prev.endMs = Math.max(prev.endMs, endMs);
    } else {
      occupied.push({ startMs, endMs });
    }
  }

  const freeSlots: Array<{ startMs: number; endMs: number }> = [];
  let cursor = dayStartMs;
  for (const busy of occupied) {
    if (busy.startMs > cursor) {
      freeSlots.push({ startMs: cursor, endMs: busy.startMs });
    }
    cursor = Math.max(cursor, busy.endMs);
  }
  if (cursor < dayEndMs) {
    freeSlots.push({ startMs: cursor, endMs: dayEndMs });
  }

  const lockedTaskIds = new Set(lockedBlocks.map((b) => b.taskId).filter(Boolean) as string[]);

  const candidates = tasks
    .filter(
      (t) =>
        !t.deletedAt &&
        !lockedTaskIds.has(t.id) &&
        t.status !== "completed" &&
        t.status !== "cancelled" &&
        t.status !== "archived" &&
        t.status !== "blocked",
    )
    .sort((a, b) => {
      const pDiff = effectivePriority(a) - effectivePriority(b);
      if (pDiff !== 0) return pDiff;
      const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
      const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
      if (aDue !== bDue) return aDue - bDue;
      return b.priorityScore - a.priorityScore;
    });

  const proposedBlocks: TimeBlock[] = [...lockedBlocks];
  const unscheduledTaskIds: string[] = [];
  const diff: PlanDiffItem[] = [];
  const conflicts: ScheduleConflict[] = [];

  for (const lb of lockedBlocks) {
    if (lb.taskId) {
      diff.push({
        taskId: lb.taskId,
        taskTitle: lb.title,
        action: "kept",
        previousStartAt: lb.startAt,
        previousEndAt: lb.endAt,
        proposedStartAt: lb.startAt,
        proposedEndAt: lb.endAt,
        reason: "Locked block preserved.",
      });
    }
  }

  for (const task of candidates) {
    const neededMs = task.estimatedMinutes * 60 * 1000;
    const deadlineMs = task.dueAt ? new Date(task.dueAt).getTime() : Infinity;
    let placed = false;

    for (let i = 0; i < freeSlots.length; i++) {
      const slot = freeSlots[i]!;
      const availableMs = slot.endMs - slot.startMs;
      if (availableMs < neededMs) continue;
      if (slot.startMs + neededMs > deadlineMs && task.deadlineHard) continue;

      const startAt = new Date(slot.startMs).toISOString();
      const endAt = new Date(slot.startMs + neededMs).toISOString();
      const prev = prevBlockByTaskId.get(task.id);

      proposedBlocks.push({
        id: prev?.id ?? createId("blk"),
        taskId: task.id,
        eventId: null,
        title: task.title,
        startAt,
        endAt,
        isLocked: false,
        source: "scheduler",
        createdAt: prev?.createdAt ?? nowIso(),
        updatedAt: nowIso(),
      });

      const action: PlanDiffItem["action"] = !prev
        ? "added"
        : prev.startAt === startAt && prev.endAt === endAt
          ? "kept"
          : "moved";

      diff.push({
        taskId: task.id,
        taskTitle: task.title,
        action,
        previousStartAt: prev?.startAt ?? null,
        previousEndAt: prev?.endAt ?? null,
        proposedStartAt: startAt,
        proposedEndAt: endAt,
        reason:
          action === "kept"
            ? "Already in optimal priority slot."
            : `Placed P${effectivePriority(task)} task (score ${task.priorityScore}) in earliest open window.`,
      });

      const nextStart = slot.startMs + neededMs + bufferMs;
      if (nextStart < slot.endMs) {
        freeSlots[i] = { startMs: nextStart, endMs: slot.endMs };
      } else {
        freeSlots.splice(i, 1);
      }
      placed = true;
      break;
    }

    if (!placed) {
      unscheduledTaskIds.push(task.id);
      const prev = prevBlockByTaskId.get(task.id);
      diff.push({
        taskId: task.id,
        taskTitle: task.title,
        action: "unscheduled",
        previousStartAt: prev?.startAt ?? null,
        previousEndAt: prev?.endAt ?? null,
        proposedStartAt: null,
        proposedEndAt: null,
        reason: "Insufficient capacity within working hours or before hard deadline.",
      });
    }
  }

  if (unscheduledTaskIds.length > 0) {
    conflicts.push({
      id: createId("cnf"),
      kind: "insufficient_capacity",
      message: `${unscheduledTaskIds.length} task${unscheduledTaskIds.length > 1 ? "s" : ""} could not fit into ${dateISO} without moving fixed events or exceeding deadlines.`,
      entityIds: unscheduledTaskIds,
    });
  }

  proposedBlocks.sort((a, b) => a.startAt.localeCompare(b.startAt));
  const overlapConflicts = detectScheduleConflicts(dateISO, events, proposedBlocks, tasks, workingHours);
  conflicts.push(...overlapConflicts);

  const addedCount = diff.filter((d) => d.action === "added").length;
  const movedCount = diff.filter((d) => d.action === "moved").length;
  const rationale = `Scheduled ${proposedBlocks.length - lockedBlocks.length} flexible block(s) around ${fixedIntervals.length} fixed/locked item(s): ${addedCount} added, ${movedCount} moved, ${unscheduledTaskIds.length} unscheduled.`;

  return {
    id: createId("prop"),
    dateISO,
    rationale,
    proposedBlocks,
    unscheduledTaskIds,
    conflicts,
    diff,
    status: "pending",
    createdAt: nowIso(),
    resolvedAt: null,
  };
}
