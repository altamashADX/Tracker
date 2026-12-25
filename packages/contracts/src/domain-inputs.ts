import { z } from "zod";

export const TaskStatusSchema = z.enum([
  "inbox",
  "ready",
  "scheduled",
  "in_progress",
  "completed",
  "waiting",
  "blocked",
  "cancelled",
  "archived",
]);

export const PriorityLevelSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);

export const TaskRecurrenceSchema = z.enum(["none", "daily", "weekdays", "weekly", "monthly"]);

export const CreateTaskInputSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(240),
  description: z.string().max(4000).optional(),
  sourceText: z.string().max(4000).optional(),
  status: TaskStatusSchema.optional(),
  projectId: z.string().min(1).nullable().optional(),
  parentTaskId: z.string().min(1).nullable().optional(),
  goalId: z.string().min(1).nullable().optional(),
  priorityOverride: PriorityLevelSchema.nullable().optional(),
  importance: z.number().int().min(1).max(5).optional(),
  urgency: z.number().int().min(1).max(5).optional(),
  consequence: z.number().int().min(1).max(5).optional(),
  estimatedMinutes: z.number().int().min(5).max(1440).optional(),
  startAt: z.string().datetime({ offset: true }).nullable().optional(),
  dueAt: z.string().datetime({ offset: true }).nullable().optional(),
  deadlineHard: z.boolean().optional(),
  recurrence: TaskRecurrenceSchema.optional(),
  recurrenceParentId: z.string().min(1).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  source: z.enum(["user", "capture", "ai", "sample", "adx_import"]).optional(),
});

export type CreateTaskInput = z.infer<typeof CreateTaskInputSchema>;

export const UpdateTaskInputSchema = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  description: z.string().max(4000).optional(),
  status: TaskStatusSchema.optional(),
  projectId: z.string().min(1).nullable().optional(),
  parentTaskId: z.string().min(1).nullable().optional(),
  goalId: z.string().min(1).nullable().optional(),
  priorityOverride: PriorityLevelSchema.nullable().optional(),
  importance: z.number().int().min(1).max(5).optional(),
  urgency: z.number().int().min(1).max(5).optional(),
  consequence: z.number().int().min(1).max(5).optional(),
  estimatedMinutes: z.number().int().min(5).max(1440).optional(),
  actualMinutes: z.number().int().min(0).max(10000).optional(),
  startAt: z.string().datetime({ offset: true }).nullable().optional(),
  dueAt: z.string().datetime({ offset: true }).nullable().optional(),
  deadlineHard: z.boolean().optional(),
  recurrence: TaskRecurrenceSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  archivedReason: z.string().max(500).nullable().optional(),
});

export type UpdateTaskInput = z.infer<typeof UpdateTaskInputSchema>;

export const CreateProjectInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(2000).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  colorToken: z.enum(["lime", "ultraviolet", "coral", "bone", "muted"]).optional(),
  goalId: z.string().min(1).nullable().optional(),
});

export const CreateCalendarEventInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional(),
  startAt: z.string().datetime({ offset: true }),
  endAt: z.string().datetime({ offset: true }),
  isFixed: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  projectId: z.string().min(1).nullable().optional(),
  contactId: z.string().min(1).nullable().optional(),
});

export const CreateCommitmentInputSchema = z.object({
  title: z.string().trim().min(1).max(240),
  description: z.string().max(2000).optional(),
  counterparty: z.string().trim().min(1).max(120),
  direction: z.enum(["owed_by_me", "owed_to_me"]).optional(),
  status: z
    .enum(["active", "waiting", "pending_approval", "fulfilled", "renegotiated", "cancelled"])
    .optional(),
  dueAt: z.string().datetime({ offset: true }).nullable().optional(),
  contactId: z.string().min(1).nullable().optional(),
  projectId: z.string().min(1).nullable().optional(),
  taskId: z.string().min(1).nullable().optional(),
  sourceText: z.string().max(2000).optional(),
});

export const CreateFollowUpInputSchema = z.object({
  commitmentId: z.string().min(1).nullable().optional(),
  contactId: z.string().min(1).nullable().optional(),
  taskId: z.string().min(1).nullable().optional(),
  nextAction: z.string().trim().min(1).max(240),
  dueAt: z.string().datetime({ offset: true }),
});

export const CreateMemoryInputSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  category: z.string().trim().min(1).max(60).optional(),
  confidence: z.enum(["confirmed", "inferred"]).optional(),
  sourceConversationId: z.string().min(1).nullable().optional(),
  sourceMessageId: z.string().min(1).nullable().optional(),
  linkedEntityIds: z.array(z.string().min(1)).max(20).optional(),
});

export const UpdateProfileInputSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  workingHours: z
    .object({
      startMinute: z.number().int().min(0).max(1439),
      endMinute: z.number().int().min(1).max(1440),
      daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    })
    .optional(),
  bufferMinutes: z.number().int().min(0).max(60).optional(),
  quietHours: z
    .object({
      enabled: z.boolean(),
      startMinute: z.number().int().min(0).max(1439),
      endMinute: z.number().int().min(0).max(1439),
    })
    .optional(),
  cloudAiEnabled: z.boolean().optional(),
  theme: z.enum(["obsidian", "bone"]).optional(),
  reducedMotion: z.boolean().optional(),
  conversationRetentionLimit: z.number().int().min(1).max(500).optional(),
});

export const BackupEnvelopeV1Schema = z.object({
  format: z.literal("tracker.backup"),
  schemaVersion: z.literal(1),
  exportedAt: z.string().datetime({ offset: true }),
  checksumSha256: z.string().regex(/^[a-f0-9]{64}$/),
  data: z.record(z.unknown()),
});

export type BackupEnvelopeV1 = z.infer<typeof BackupEnvelopeV1Schema>;
