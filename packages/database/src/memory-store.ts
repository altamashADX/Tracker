import type {
  Attachment,
  AuditEvent,
  AvailabilityRule,
  CalendarEvent,
  Commitment,
  Contact,
  Conversation,
  Decision,
  EntityRelationship,
  FocusSession,
  FollowUp,
  Goal,
  Habit,
  HabitEntry,
  MemoryItem,
  Message,
  Milestone,
  Note,
  OutboxEvent,
  Project,
  Reminder,
  ScheduleProposal,
  SearchHit,
  StorageStats,
  Task,
  TaskDependency,
  TimeBlock,
  TrackerSnapshotData,
  UserProfile,
} from "@tracker/domain";
import type { TrackerStore } from "@tracker/repositories";
import { computeRecordCounts, createEmptySnapshot, searchSnapshotInMemory } from "./backup.js";

function upsertById<T extends { id: string }>(list: T[], item: T): void {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx >= 0) {
    list[idx] = structuredClone(item);
  } else {
    list.push(structuredClone(item));
  }
}

export class MemoryStore implements TrackerStore {
  public readonly adapterName: "memory" | "indexeddb" = "memory";
  protected data: TrackerSnapshotData;
  protected outbox: OutboxEvent[] = [];

  constructor(initial?: TrackerSnapshotData) {
    this.data = initial ? structuredClone(initial) : createEmptySnapshot();
  }

  async init(): Promise<void> {}
  async close(): Promise<void> {}

  protected async afterMutate(): Promise<void> {}

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    const backup = structuredClone(this.data);
    const outboxBackup = structuredClone(this.outbox);
    try {
      const result = await fn();
      await this.afterMutate();
      return result;
    } catch (err) {
      this.data = backup;
      this.outbox = outboxBackup;
      throw err;
    }
  }

  async getProfile(): Promise<UserProfile> {
    return structuredClone(this.data.profile);
  }
  async saveProfile(profile: UserProfile): Promise<void> {
    this.data.profile = structuredClone(profile);
    await this.afterMutate();
  }

  async listTasks(includeDeleted = false): Promise<Task[]> {
    return structuredClone(includeDeleted ? this.data.tasks : this.data.tasks.filter((t) => !t.deletedAt));
  }
  async getTask(id: string): Promise<Task | null> {
    const found = this.data.tasks.find((t) => t.id === id);
    return found ? structuredClone(found) : null;
  }
  async saveTask(task: Task): Promise<void> {
    upsertById(this.data.tasks, task);
    await this.afterMutate();
  }
  async deleteTask(id: string): Promise<void> {
    this.data.tasks = this.data.tasks.filter((t) => t.id !== id);
    this.data.dependencies = this.data.dependencies.filter(
      (d) => d.predecessorTaskId !== id && d.successorTaskId !== id,
    );
    await this.afterMutate();
  }

  async listDependencies(): Promise<TaskDependency[]> {
    return structuredClone(this.data.dependencies);
  }
  async saveDependency(dep: TaskDependency): Promise<void> {
    upsertById(this.data.dependencies, dep);
    await this.afterMutate();
  }
  async deleteDependency(id: string): Promise<void> {
    this.data.dependencies = this.data.dependencies.filter((d) => d.id !== id);
    await this.afterMutate();
  }

  async listProjects(includeDeleted = false): Promise<Project[]> {
    return structuredClone(
      includeDeleted ? this.data.projects : this.data.projects.filter((p) => !p.deletedAt),
    );
  }
  async saveProject(project: Project): Promise<void> {
    upsertById(this.data.projects, project);
    await this.afterMutate();
  }

  async listEvents(includeDeleted = false): Promise<CalendarEvent[]> {
    return structuredClone(
      includeDeleted ? this.data.events : this.data.events.filter((e) => !e.deletedAt),
    );
  }
  async saveEvent(event: CalendarEvent): Promise<void> {
    upsertById(this.data.events, event);
    await this.afterMutate();
  }
  async deleteEvent(id: string): Promise<void> {
    this.data.events = this.data.events.filter((e) => e.id !== id);
    await this.afterMutate();
  }

  async listTimeBlocks(): Promise<TimeBlock[]> {
    return structuredClone(this.data.timeBlocks);
  }
  async saveTimeBlock(block: TimeBlock): Promise<void> {
    upsertById(this.data.timeBlocks, block);
    await this.afterMutate();
  }
  async deleteTimeBlock(id: string): Promise<void> {
    this.data.timeBlocks = this.data.timeBlocks.filter((b) => b.id !== id);
    await this.afterMutate();
  }
  async replaceTimeBlocksForDate(dateISO: string, blocks: TimeBlock[]): Promise<void> {
    this.data.timeBlocks = this.data.timeBlocks.filter((b) => !b.startAt.startsWith(dateISO));
    this.data.timeBlocks.push(...structuredClone(blocks));
    await this.afterMutate();
  }

  async listAvailabilityRules(): Promise<AvailabilityRule[]> {
    return structuredClone(this.data.availabilityRules);
  }
  async saveAvailabilityRule(rule: AvailabilityRule): Promise<void> {
    upsertById(this.data.availabilityRules, rule);
    await this.afterMutate();
  }

  async listGoals(): Promise<Goal[]> {
    return structuredClone(this.data.goals);
  }
  async saveGoal(goal: Goal): Promise<void> {
    upsertById(this.data.goals, goal);
    await this.afterMutate();
  }

  async listMilestones(): Promise<Milestone[]> {
    return structuredClone(this.data.milestones);
  }
  async saveMilestone(milestone: Milestone): Promise<void> {
    upsertById(this.data.milestones, milestone);
    await this.afterMutate();
  }

  async listHabits(): Promise<Habit[]> {
    return structuredClone(this.data.habits);
  }
  async saveHabit(habit: Habit): Promise<void> {
    upsertById(this.data.habits, habit);
    await this.afterMutate();
  }

  async listHabitEntries(): Promise<HabitEntry[]> {
    return structuredClone(this.data.habitEntries);
  }
  async saveHabitEntry(entry: HabitEntry): Promise<void> {
    upsertById(this.data.habitEntries, entry);
    await this.afterMutate();
  }

  async listCommitments(): Promise<Commitment[]> {
    return structuredClone(this.data.commitments);
  }
  async saveCommitment(commitment: Commitment): Promise<void> {
    upsertById(this.data.commitments, commitment);
    await this.afterMutate();
  }

  async listFollowUps(): Promise<FollowUp[]> {
    return structuredClone(this.data.followUps);
  }
  async saveFollowUp(followUp: FollowUp): Promise<void> {
    upsertById(this.data.followUps, followUp);
    await this.afterMutate();
  }

  async listContacts(): Promise<Contact[]> {
    return structuredClone(this.data.contacts);
  }
  async saveContact(contact: Contact): Promise<void> {
    upsertById(this.data.contacts, contact);
    await this.afterMutate();
  }

  async listNotes(includeDeleted = false): Promise<Note[]> {
    return structuredClone(includeDeleted ? this.data.notes : this.data.notes.filter((n) => !n.deletedAt));
  }
  async saveNote(note: Note): Promise<void> {
    upsertById(this.data.notes, note);
    await this.afterMutate();
  }

  async listDecisions(): Promise<Decision[]> {
    return structuredClone(this.data.decisions);
  }
  async saveDecision(decision: Decision): Promise<void> {
    upsertById(this.data.decisions, decision);
    await this.afterMutate();
  }

  async listAttachments(): Promise<Attachment[]> {
    return structuredClone(this.data.attachments);
  }
  async saveAttachment(attachment: Attachment): Promise<void> {
    upsertById(this.data.attachments, attachment);
    await this.afterMutate();
  }

  async listConversations(): Promise<Conversation[]> {
    return structuredClone(
      [...this.data.conversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    );
  }
  async saveConversation(conversation: Conversation): Promise<void> {
    upsertById(this.data.conversations, conversation);
    await this.afterMutate();
  }
  async deleteConversation(id: string): Promise<void> {
    this.data.conversations = this.data.conversations.filter((c) => c.id !== id);
    this.data.messages = this.data.messages.filter((m) => m.conversationId !== id);
    await this.afterMutate();
  }

  async listMessages(conversationId?: string): Promise<Message[]> {
    const filtered = conversationId
      ? this.data.messages.filter((m) => m.conversationId === conversationId)
      : this.data.messages;
    return structuredClone([...filtered].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
  }
  async saveMessage(message: Message): Promise<void> {
    upsertById(this.data.messages, message);
    await this.afterMutate();
  }
  async deleteMessagesForConversation(conversationId: string): Promise<void> {
    this.data.messages = this.data.messages.filter((m) => m.conversationId !== conversationId);
    await this.afterMutate();
  }

  async listMemories(includeDeleted = false): Promise<MemoryItem[]> {
    return structuredClone(
      includeDeleted ? this.data.memories : this.data.memories.filter((m) => !m.deletedAt),
    );
  }
  async saveMemory(memory: MemoryItem): Promise<void> {
    upsertById(this.data.memories, memory);
    await this.afterMutate();
  }

  async listReminders(): Promise<Reminder[]> {
    return structuredClone(this.data.reminders);
  }
  async saveReminder(reminder: Reminder): Promise<void> {
    upsertById(this.data.reminders, reminder);
    await this.afterMutate();
  }
  async findReminderByLogicalKey(logicalKey: string): Promise<Reminder | null> {
    const found = this.data.reminders.find((r) => r.logicalKey === logicalKey);
    return found ? structuredClone(found) : null;
  }

  async listFocusSessions(): Promise<FocusSession[]> {
    return structuredClone(this.data.focusSessions);
  }
  async saveFocusSession(session: FocusSession): Promise<void> {
    upsertById(this.data.focusSessions, session);
    await this.afterMutate();
  }

  async listAuditEvents(limit = 200): Promise<AuditEvent[]> {
    return structuredClone(
      [...this.data.auditEvents].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, limit),
    );
  }
  async appendAuditEvent(event: AuditEvent): Promise<void> {
    this.data.auditEvents.push(structuredClone(event));
    await this.afterMutate();
  }

  async listOutboxEvents(): Promise<OutboxEvent[]> {
    return structuredClone(this.outbox);
  }
  async saveOutboxEvent(event: OutboxEvent): Promise<void> {
    const existing = this.outbox.findIndex((o) => o.dedupKey === event.dedupKey || o.id === event.id);
    if (existing >= 0) {
      this.outbox[existing] = structuredClone(event);
    } else {
      this.outbox.push(structuredClone(event));
    }
    await this.afterMutate();
  }

  async listRelationships(): Promise<EntityRelationship[]> {
    return structuredClone(this.data.relationships);
  }
  async saveRelationship(rel: EntityRelationship): Promise<void> {
    upsertById(this.data.relationships, rel);
    await this.afterMutate();
  }
  async deleteRelationship(id: string): Promise<void> {
    this.data.relationships = this.data.relationships.filter((r) => r.id !== id);
    await this.afterMutate();
  }

  async listProposals(): Promise<ScheduleProposal[]> {
    return structuredClone(
      [...this.data.proposals].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  }
  async saveProposal(proposal: ScheduleProposal): Promise<void> {
    upsertById(this.data.proposals, proposal);
    await this.afterMutate();
  }

  async search(query: string): Promise<SearchHit[]> {
    return searchSnapshotInMemory(this.data, query);
  }

  async exportSnapshot(): Promise<TrackerSnapshotData> {
    return structuredClone(this.data);
  }

  async restoreSnapshot(snapshot: TrackerSnapshotData): Promise<void> {
    this.data = structuredClone(snapshot);
    await this.afterMutate();
  }

  async getStorageStats(lastBackupAt: string | null = null): Promise<StorageStats> {
    const encoded = new TextEncoder().encode(JSON.stringify(this.data)).byteLength;
    return {
      adapter: this.adapterName,
      estimatedBytes: encoded,
      quotaBytes: null,
      recordCounts: computeRecordCounts(this.data),
      lastBackupAt,
      warnings:
        this.adapterName === "memory"
          ? ["Using ephemeral in-memory storage. Data clears on refresh."]
          : [],
    };
  }

  async checkIntegrity(): Promise<{ ok: boolean; details: string }> {
    const taskIds = new Set(this.data.tasks.map((t) => t.id));
    for (const dep of this.data.dependencies) {
      if (!taskIds.has(dep.predecessorTaskId) || !taskIds.has(dep.successorTaskId)) {
        return { ok: false, details: `Orphaned dependency reference ${dep.id}` };
      }
    }
    return { ok: true, details: `Verified ${this.data.tasks.length} tasks and ${this.data.commitments.length} commitments.` };
  }
}
