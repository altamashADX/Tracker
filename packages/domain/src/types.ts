export type TaskStatus =
  | "inbox"
  | "ready"
  | "scheduled"
  | "in_progress"
  | "completed"
  | "waiting"
  | "blocked"
  | "cancelled"
  | "archived";

export type PriorityLevel = 0 | 1 | 2 | 3 | 4;

export interface PriorityFactor {
  code: string;
  label: string;
  delta: number;
}

export type EntityType =
  | "task"
  | "project"
  | "event"
  | "goal"
  | "milestone"
  | "habit"
  | "commitment"
  | "followup"
  | "contact"
  | "note"
  | "decision"
  | "memory";

export type RelationshipType =
  | "belongs_to"
  | "supports"
  | "blocks"
  | "committed_to"
  | "follows_up"
  | "decided_in"
  | "linked_to"
  | "mentions";

export type ThemeMode = "obsidian" | "bone";

export interface WorkingHours {
  startMinute: number; // e.g. 540 = 09:00
  endMinute: number;   // e.g. 1140 = 19:00
  daysOfWeek: number[]; // 0 = Sunday .. 6 = Saturday
}

export interface QuietHours {
  enabled: boolean;
  startMinute: number; // e.g. 1320 = 22:00
  endMinute: number;   // e.g. 420 = 07:00
}

export interface UserProfile {
  id: string;
  displayName: string;
  timezone: string;
  workingHours: WorkingHours;
  bufferMinutes: number;
  quietHours: QuietHours;
  cloudAiEnabled: boolean;
  aiProviderLabel: string;
  syncEnabled: boolean;
  theme: ThemeMode;
  reducedMotion: boolean;
  conversationRetentionLimit: number;
  sampleDataLoaded: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TaskRecurrence = "none" | "daily" | "weekdays" | "weekly" | "monthly";

export interface Task {
  id: string;
  title: string;
  description: string;
  sourceText: string;
  status: TaskStatus;
  projectId: string | null;
  parentTaskId: string | null;
  goalId: string | null;
  prioritySuggested: PriorityLevel;
  priorityOverride: PriorityLevel | null;
  priorityScore: number;
  priorityFactors: PriorityFactor[];
  importance: number; // 1..5
  urgency: number;    // 1..5
  consequence: number; // 1..5
  estimatedMinutes: number;
  actualMinutes: number;
  startAt: string | null;
  dueAt: string | null;
  deadlineHard: boolean;
  recurrence?: TaskRecurrence;
  recurrenceParentId?: string | null;
  tags: string[];
  source: "user" | "capture" | "ai" | "sample" | "adx_import";
  archivedReason: string | null;
  completedAt: string | null;
  revision: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface TaskDependency {
  id: string;
  predecessorTaskId: string;
  successorTaskId: string;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  category: string;
  colorToken: "lime" | "ultraviolet" | "coral" | "bone" | "muted";
  goalId: string | null;
  status: "active" | "paused" | "completed" | "archived";
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  isFixed: boolean;
  isLocked: boolean;
  projectId: string | null;
  contactId: string | null;
  source: "user" | "sample" | "external";
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface TimeBlock {
  id: string;
  taskId: string | null;
  eventId: string | null;
  title: string;
  startAt: string;
  endAt: string;
  isLocked: boolean;
  source: "user" | "scheduler" | "sample";
  createdAt: string;
  updatedAt: string;
}

export interface AvailabilityRule {
  id: string;
  dayOfWeek: number; // 0..6
  startMinute: number;
  endMinute: number;
  label: string;
  isAvailable: boolean;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  category: string;
  targetDate: string | null;
  status: "active" | "achieved" | "paused" | "archived";
  createdAt: string;
  updatedAt: string;
}

export interface Milestone {
  id: string;
  goalId: string;
  projectId: string | null;
  title: string;
  dueAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface Habit {
  id: string;
  title: string;
  frequency: "daily" | "weekdays" | "weekly";
  targetMinutes: number;
  streak: number;
  createdAt: string;
  updatedAt: string;
}

export interface HabitEntry {
  id: string;
  habitId: string;
  dateISO: string;
  completed: boolean;
  recordedAt: string;
}

export type CommitmentStatus =
  | "active"
  | "waiting"
  | "pending_approval"
  | "fulfilled"
  | "renegotiated"
  | "cancelled";

export interface Commitment {
  id: string;
  title: string;
  description: string;
  counterparty: string;
  direction: "owed_by_me" | "owed_to_me";
  status: CommitmentStatus;
  dueAt: string | null;
  contactId: string | null;
  projectId: string | null;
  taskId: string | null;
  sourceText: string;
  renegotiationNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FollowUp {
  id: string;
  commitmentId: string | null;
  contactId: string | null;
  taskId: string | null;
  nextAction: string;
  dueAt: string;
  status: "open" | "done" | "snoozed" | "cancelled";
  createdAt: string;
  updatedAt: string;
}

export interface Contact {
  id: string;
  name: string;
  role: string;
  organization: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  linkedEntityType: EntityType | null;
  linkedEntityId: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Decision {
  id: string;
  title: string;
  rationale: string;
  projectId: string | null;
  source: string;
  decidedAt: string;
  createdAt: string;
}

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  storageRef: string;
  linkedEntityType: EntityType;
  linkedEntityId: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  exportedAt: string | null;
}

export interface Message {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  providerMode: "local_deterministic" | "local_model" | "cloud_byok";
  structuredPayload: Record<string, unknown> | null;
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  content: string;
  category: string;
  confidence: "confirmed" | "inferred";
  sourceConversationId: string | null;
  sourceMessageId: string | null;
  linkedEntityIds: string[];
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Reminder {
  id: string;
  logicalKey: string;
  targetType: "task" | "commitment" | "event" | "habit" | "followup";
  targetId: string;
  title: string;
  triggerAt: string;
  status: "scheduled" | "delivered" | "acknowledged" | "cancelled" | "failed";
  deliveryAttempts: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FocusSession {
  id: string;
  taskId: string;
  plannedMinutes: number;
  elapsedSeconds: number;
  status: "active" | "paused" | "completed" | "cancelled";
  startedAt: string;
  endedAt: string | null;
}

export interface AuditEvent {
  id: string;
  actor: "user" | "system" | "ai";
  action: string;
  entityType: string;
  entityId: string;
  source: string;
  approvalStatus: "auto" | "approved" | "rejected" | "blocked";
  previousState: Record<string, unknown> | null;
  nextState: Record<string, unknown> | null;
  timestamp: string;
}

export interface EntityRelationship {
  id: string;
  sourceType: EntityType;
  sourceId: string;
  targetType: EntityType;
  targetId: string;
  relation: RelationshipType;
  label: string;
  createdAt: string;
}

export interface ScheduleConflict {
  id: string;
  kind: "overlap" | "after_deadline" | "outside_working_hours" | "insufficient_capacity" | "locked_protected";
  message: string;
  entityIds: string[];
}

export interface PlanDiffItem {
  taskId: string;
  taskTitle: string;
  action: "added" | "moved" | "kept" | "unscheduled";
  previousStartAt: string | null;
  previousEndAt: string | null;
  proposedStartAt: string | null;
  proposedEndAt: string | null;
  reason: string;
}

export interface ScheduleProposal {
  id: string;
  dateISO: string;
  rationale: string;
  proposedBlocks: TimeBlock[];
  unscheduledTaskIds: string[];
  conflicts: ScheduleConflict[];
  diff: PlanDiffItem[];
  status: "pending" | "applied" | "rejected";
  createdAt: string;
  resolvedAt: string | null;
}

export interface TrackerSnapshotData {
  profile: UserProfile;
  tasks: Task[];
  dependencies: TaskDependency[];
  projects: Project[];
  events: CalendarEvent[];
  timeBlocks: TimeBlock[];
  availabilityRules: AvailabilityRule[];
  goals: Goal[];
  milestones: Milestone[];
  habits: Habit[];
  habitEntries: HabitEntry[];
  commitments: Commitment[];
  followUps: FollowUp[];
  contacts: Contact[];
  notes: Note[];
  decisions: Decision[];
  attachments: Attachment[];
  conversations: Conversation[];
  messages: Message[];
  memories: MemoryItem[];
  reminders: Reminder[];
  focusSessions: FocusSession[];
  auditEvents: AuditEvent[];
  relationships: EntityRelationship[];
  proposals: ScheduleProposal[];
}

export interface SearchHit {
  entityType: EntityType;
  id: string;
  title: string;
  snippet: string;
  score: number;
}

export interface StorageStats {
  adapter: "sqlite" | "indexeddb" | "memory";
  estimatedBytes: number;
  quotaBytes: number | null;
  recordCounts: Record<string, number>;
  lastBackupAt: string | null;
  warnings: string[];
}

export function effectivePriority(task: Pick<Task, "prioritySuggested" | "priorityOverride">): PriorityLevel {
  return task.priorityOverride !== null ? task.priorityOverride : task.prioritySuggested;
}
