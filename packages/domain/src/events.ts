export type DomainEventType =
  | "TASK_CAPTURED"
  | "TASK_UPDATED"
  | "TASK_COMPLETED"
  | "DEADLINE_APPROACHING"
  | "COMMITMENT_CREATED"
  | "COMMITMENT_UPDATED"
  | "FOLLOWUP_DUE"
  | "CALENDAR_CONFLICT_DETECTED"
  | "SCHEDULE_PROPOSED"
  | "SCHEDULE_CHANGED"
  | "BACKUP_CREATED"
  | "CONVERSATION_PRUNED"
  | "MEMORY_DELETED";

export interface OutboxEvent {
  id: string;
  type: DomainEventType;
  dedupKey: string;
  payload: Record<string, unknown>;
  status: "pending" | "processed" | "failed";
  attempts: number;
  lastError?: string | null;
  createdAt: string;
  processedAt?: string | null;
}
