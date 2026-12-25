import type { PriorityLevel, Task, TaskDependency, TaskRecurrence } from "@tracker/domain";

export function wouldCreateCycle(
  existing: TaskDependency[],
  predecessorTaskId: string,
  successorTaskId: string,
): boolean {
  if (predecessorTaskId === successorTaskId) return true;
  const adjacency = new Map<string, string[]>();
  for (const dep of existing) {
    const list = adjacency.get(dep.predecessorTaskId) ?? [];
    list.push(dep.successorTaskId);
    adjacency.set(dep.predecessorTaskId, list);
  }
  // Check if predecessor is reachable starting from successor.
  const stack = [successorTaskId];
  const visited = new Set<string>();
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === predecessorTaskId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const nexts = adjacency.get(current) ?? [];
    for (const next of nexts) stack.push(next);
  }
  return false;
}

export function getBlockingPredecessorIds(
  taskId: string,
  tasks: Task[],
  dependencies: TaskDependency[],
): string[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return dependencies
    .filter((d) => d.successorTaskId === taskId)
    .map((d) => d.predecessorTaskId)
    .filter((predId) => {
      const pred = byId.get(predId);
      return pred && !pred.deletedAt && pred.status !== "completed" && pred.status !== "cancelled";
    });
}

export function countDependentTasks(taskId: string, dependencies: TaskDependency[]): number {
  return dependencies.filter((d) => d.predecessorTaskId === taskId).length;
}

export function computeNextRecurrenceDueAt(
  baseDueAt: string | null,
  recurrence: TaskRecurrence,
  now = new Date(),
): string | null {
  if (recurrence === "none") return null;
  const base = baseDueAt ? new Date(baseDueAt) : new Date(now);
  if (Number.isNaN(base.getTime())) return null;
  const next = new Date(base);

  if (recurrence === "daily") {
    next.setDate(next.getDate() + 1);
  } else if (recurrence === "weekdays") {
    do {
      next.setDate(next.getDate() + 1);
    } while (next.getDay() === 0 || next.getDay() === 6);
  } else if (recurrence === "weekly") {
    next.setDate(next.getDate() + 7);
  } else if (recurrence === "monthly") {
    const origDay = base.getDate();
    next.setDate(1);
    next.setMonth(next.getMonth() + 1);
    const daysInMonth = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(origDay, daysInMonth));
  }

  return next.toISOString();
}

export interface ParsedCaptureResult {
  kind: "task" | "commitment";
  title: string;
  sourceText: string;
  dueAt: string | null;
  estimatedMinutes: number;
  priorityOverride: PriorityLevel | null;
  importance: number;
  urgency: number;
  recurrence: TaskRecurrence;
  tags: string[];
  projectHint: string | null;
  counterparty: string | null;
  ambiguousDate: boolean;
  ambiguityQuestion: string | null;
  extractedNotes: string[];
}

function toOffsetIso(date: Date): string {
  const pad = (n: number) => String(Math.abs(Math.floor(n))).padStart(2, "0");
  const offsetMin = -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const oh = pad(Math.floor(Math.abs(offsetMin) / 60));
  const om = pad(Math.abs(offsetMin) % 60);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:00${sign}${oh}:${om}`;
}

function parseTimeHint(text: string): { hour: number; minute: number } | null {
  const match = text.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (match) {
    let hour = Number(match[1]);
    const minute = Number(match[2] ?? 0);
    const meridiem = match[3]!.toLowerCase();
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) return { hour, minute };
  }
  const h24 = text.match(/\b(?:at\s+)([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (h24) {
    return { hour: Number(h24[1]), minute: Number(h24[2]) };
  }
  return null;
}

/**
 * Deterministic natural-language capture parser.
 * Never silently invents dates for ambiguous expressions (AT-004 / CAP-005).
 */
export function parseNaturalCapture(
  rawText: string,
  options: { now?: Date } = {},
): ParsedCaptureResult {
  const sourceText = rawText.trim();
  const now = options.now ? new Date(options.now) : new Date();
  const extractedNotes: string[] = [];

  // Tags (#tag) and project hint (@project)
  const tags: string[] = [];
  for (const m of sourceText.matchAll(/#([a-zA-Z0-9_-]+)/g)) {
    tags.push(m[1]!.toLowerCase());
  }
  const projectMatch = sourceText.match(/@([a-zA-Z0-9_-]+)/);
  const projectHint = projectMatch ? projectMatch[1]! : null;

  // Duration extraction
  let estimatedMinutes = 30;
  const hourMinMatch = sourceText.match(/\b(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours)\b/i);
  const minMatch = sourceText.match(/\b(\d+)\s*(m|min|mins|minute|minutes)\b/i);
  if (hourMinMatch) {
    estimatedMinutes = Math.max(5, Math.min(480, Math.round(Number(hourMinMatch[1]) * 60)));
    extractedNotes.push(`Estimated ${estimatedMinutes} min`);
  } else if (minMatch) {
    estimatedMinutes = Math.max(5, Math.min(480, Number(minMatch[1])));
    extractedNotes.push(`Estimated ${estimatedMinutes} min`);
  }

  // Priority extraction
  let priorityOverride: PriorityLevel | null = null;
  let importance = 3;
  let urgency = 3;
  const explicitP = sourceText.match(/\b[pP]([0-4])\b/);
  if (explicitP) {
    priorityOverride = Number(explicitP[1]) as PriorityLevel;
    importance = Math.max(1, 5 - priorityOverride);
    urgency = Math.max(1, 5 - priorityOverride);
    extractedNotes.push(`Priority P${priorityOverride}`);
  } else if (/\b(critical|asap|urgent)\b/i.test(sourceText)) {
    importance = 5;
    urgency = 5;
    extractedNotes.push("High urgency detected");
  } else if (/\b(low priority|someday|optional)\b/i.test(sourceText)) {
    importance = 2;
    urgency = 1;
  }

  // Commitment detection
  let kind: "task" | "commitment" = "task";
  let counterparty: string | null = null;
  const promiseMatch = sourceText.match(
    /\b(?:[Pp]romised?|[Cc]ommitted to|[Ff]ollow up with|[Ss]end .+ to|[Ww]aiting on)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/,
  );
  if (promiseMatch) {
    kind = "commitment";
    counterparty = promiseMatch[1]!;
    extractedNotes.push(`Commitment with ${counterparty}`);
  }

  // Date parsing — strict separation between clear vs ambiguous expressions
  let dueAt: string | null = null;
  let ambiguousDate = false;
  let ambiguityQuestion: string | null = null;

  const isoDateMatch = sourceText.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  const timeHint = parseTimeHint(sourceText);

  if (isoDateMatch) {
    const [y, m, d] = isoDateMatch[1]!.split("-").map(Number);
    const dt = new Date(y!, (m ?? 1) - 1, d!, timeHint?.hour ?? 17, timeHint?.minute ?? 0, 0);
    dueAt = toOffsetIso(dt);
    extractedNotes.push(`Due ${isoDateMatch[1]}`);
  } else if (/\btomorrow\b/i.test(sourceText)) {
    const dt = new Date(now);
    dt.setDate(dt.getDate() + 1);
    dt.setHours(timeHint?.hour ?? 17, timeHint?.minute ?? 0, 0, 0);
    dueAt = toOffsetIso(dt);
    extractedNotes.push("Due tomorrow");
  } else if (/\btoday|tonight\b/i.test(sourceText)) {
    const dt = new Date(now);
    const defaultHour = /\btonight\b/i.test(sourceText) ? 20 : 18;
    dt.setHours(timeHint?.hour ?? defaultHour, timeHint?.minute ?? 0, 0, 0);
    dueAt = toOffsetIso(dt);
    extractedNotes.push(/\btonight\b/i.test(sourceText) ? "Due tonight" : "Due today");
  } else if (/\b(soon|later|next week|sometime|eventually|by end of week|this weekend)\b/i.test(sourceText)) {
    // Do NOT silently invent a date!
    dueAt = null;
    ambiguousDate = true;
    ambiguityQuestion = "When should this be due? I left the due date unset rather than guessing.";
  }

  // Recurrence extraction
  let recurrence: TaskRecurrence = "none";
  if (/\b(every weekday|weekdays)\b/i.test(sourceText)) {
    recurrence = "weekdays";
    extractedNotes.push("Repeats weekdays");
  } else if (/\b(every day|daily)\b/i.test(sourceText)) {
    recurrence = "daily";
    extractedNotes.push("Repeats daily");
  } else if (/\b(every week|weekly)\b/i.test(sourceText)) {
    recurrence = "weekly";
    extractedNotes.push("Repeats weekly");
  } else if (/\b(every month|monthly)\b/i.test(sourceText)) {
    recurrence = "monthly";
    extractedNotes.push("Repeats monthly");
  }

  // Clean display title while keeping full original sourceText untouched.
  let title = sourceText
    .replace(/#[a-zA-Z0-9_-]+/g, "")
    .replace(/@[a-zA-Z0-9_-]+/g, "")
    .replace(/\b[pP][0-4]\b/g, "")
    .replace(/\b\d+(?:\.\d+)?\s*(?:h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b/gi, "")
    .replace(/\b(?:by|on|at)\s+(?:today|tonight|tomorrow|\d{4}-\d{2}-\d{2})\b/gi, "")
    .replace(/\b(?:every\s+(?:day|weekday|week|month)|daily|weekdays|weekly|monthly)\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/[,;:\s]+$/, "")
    .trim();

  if (!title) title = sourceText;

  return {
    kind,
    title,
    sourceText,
    dueAt,
    estimatedMinutes,
    priorityOverride,
    importance,
    urgency,
    recurrence,
    tags,
    projectHint,
    counterparty,
    ambiguousDate,
    ambiguityQuestion,
    extractedNotes,
  };
}
