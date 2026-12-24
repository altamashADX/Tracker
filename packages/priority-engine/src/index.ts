import type { PriorityFactor, PriorityLevel, Task } from "@tracker/domain";

export interface PriorityCalculationInput {
  importance: number; // 1..5
  urgency: number;    // 1..5
  consequence: number; // 1..5
  dueAt: string | null;
  deadlineHard: boolean;
  blocksOtherCount: number;
  isBlocked: boolean;
  priorityOverride: PriorityLevel | null;
  now?: Date;
}

export interface PriorityCalculationResult {
  score: number;
  suggested: PriorityLevel;
  effective: PriorityLevel;
  factors: PriorityFactor[];
}

export function calculatePriority(input: PriorityCalculationInput): PriorityCalculationResult {
  const now = input.now ?? new Date();
  const factors: PriorityFactor[] = [];
  let score = 0;

  const impDelta = input.importance * 10;
  score += impDelta;
  factors.push({ code: "IMPORTANCE", label: `Importance ${input.importance}/5`, delta: impDelta });

  const urgDelta = input.urgency * 8;
  score += urgDelta;
  factors.push({ code: "URGENCY", label: `Urgency ${input.urgency}/5`, delta: urgDelta });

  const consDelta = input.consequence * 6;
  score += consDelta;
  factors.push({ code: "CONSEQUENCE", label: `Consequence ${input.consequence}/5`, delta: consDelta });

  if (input.dueAt) {
    const dueMs = new Date(input.dueAt).getTime();
    const diffHours = (dueMs - now.getTime()) / (1000 * 60 * 60);
    if (diffHours < 0) {
      score += 32;
      factors.push({ code: "OVERDUE", label: "Past due date", delta: 32 });
    } else if (diffHours <= 24) {
      score += 24;
      factors.push({ code: "DUE_24H", label: "Due within 24h", delta: 24 });
    } else if (diffHours <= 72) {
      score += 14;
      factors.push({ code: "DUE_72H", label: "Due within 3 days", delta: 14 });
    } else if (diffHours <= 168) {
      score += 6;
      factors.push({ code: "DUE_7D", label: "Due within 7 days", delta: 6 });
    }
    if (input.deadlineHard) {
      score += 8;
      factors.push({ code: "HARD_DEADLINE", label: "Hard deadline", delta: 8 });
    }
  }

  if (input.blocksOtherCount > 0) {
    const depDelta = Math.min(20, input.blocksOtherCount * 10);
    score += depDelta;
    factors.push({
      code: "UNBLOCKS_OTHERS",
      label: `Unblocks ${input.blocksOtherCount} task${input.blocksOtherCount > 1 ? "s" : ""}`,
      delta: depDelta,
    });
  }

  if (input.isBlocked) {
    score -= 18;
    factors.push({ code: "BLOCKED", label: "Waiting on prerequisite task", delta: -18 });
  }

  let suggested: PriorityLevel = 4;
  if (score >= 105) suggested = 0;
  else if (score >= 82) suggested = 1;
  else if (score >= 60) suggested = 2;
  else if (score >= 38) suggested = 3;

  const effective: PriorityLevel =
    input.priorityOverride !== null ? input.priorityOverride : suggested;

  if (input.priorityOverride !== null) {
    factors.push({
      code: "MANUAL_OVERRIDE",
      label: `Manual override locked at P${input.priorityOverride}`,
      delta: 0,
    });
  }

  return { score: Math.max(0, Math.round(score)), suggested, effective, factors };
}

export function applyPriorityToTask(
  task: Task,
  blocksOtherCount: number,
  isBlocked: boolean,
  now = new Date(),
): Task {
  const calc = calculatePriority({
    importance: task.importance,
    urgency: task.urgency,
    consequence: task.consequence,
    dueAt: task.dueAt,
    deadlineHard: task.deadlineHard,
    blocksOtherCount,
    isBlocked,
    priorityOverride: task.priorityOverride,
    now,
  });

  return {
    ...task,
    prioritySuggested: calc.suggested,
    priorityScore: calc.score,
    priorityFactors: calc.factors,
  };
}
