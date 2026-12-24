import { DatabaseSync } from "node:sqlite";
import {
  TrackerError,
  type Attachment,
  type AuditEvent,
  type AvailabilityRule,
  type CalendarEvent,
  type Commitment,
  type Contact,
  type Conversation,
  type Decision,
  type EntityRelationship,
  type FocusSession,
  type FollowUp,
  type Goal,
  type Habit,
  type HabitEntry,
  type MemoryItem,
  type Message,
  type Milestone,
  type Note,
  type OutboxEvent,
  type Project,
  type Reminder,
  type ScheduleProposal,
  type SearchHit,
  type StorageStats,
  type Task,
  type TaskDependency,
  type TimeBlock,
  type TrackerSnapshotData,
  type UserProfile,
} from "@tracker/domain";
import { createDefaultProfile, type TrackerStore } from "@tracker/repositories";
import { computeRecordCounts } from "./backup.js";
import { MIGRATIONS } from "./migrations.js";

/**
 * Real SQLite adapter powered by Node 22 built-in `node:sqlite`.
 * Enforces foreign keys, runs versioned DDL migrations, uses FTS5 full-text search,
 * supports atomic transactions, and exposes PRAGMA integrity_check.
 */
export class SqliteStore implements TrackerStore {
  public readonly adapterName = "sqlite" as const;
  private db: DatabaseSync;
  private txDepth = 0;

  constructor(private readonly filePath: string = ":memory:") {
    this.db = new DatabaseSync(this.filePath);
  }

  async init(): Promise<void> {
    this.db.exec("PRAGMA foreign_keys = ON;");
    if (this.filePath !== ":memory:") {
      this.db.exec("PRAGMA journal_mode = WAL;");
    }
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL);",
    );

    const applied = new Set<number>(
      (this.db.prepare("SELECT version FROM schema_migrations").all() as Array<{ version: number }>).map(
        (r) => r.version,
      ),
    );

    for (const migration of MIGRATIONS) {
      if (applied.has(migration.version)) continue;
      this.db.exec("BEGIN IMMEDIATE;");
      try {
        this.db.exec(migration.sql);
        this.db
          .prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)")
          .run(migration.version, migration.name, new Date().toISOString());
        this.db.exec("COMMIT;");
      } catch (err) {
        this.db.exec("ROLLBACK;");
        throw new TrackerError("STORAGE_ERROR", `Migration ${migration.version} failed.`, err);
      }
    }

    const row = this.db.prepare("SELECT payload_json FROM user_profile LIMIT 1").get() as
      | { payload_json: string }
      | undefined;
    if (!row) {
      await this.saveProfile(createDefaultProfile());
    }
  }

  async close(): Promise<void> {
    this.db.close();
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    if (this.txDepth > 0) {
      return fn();
    }
    this.txDepth += 1;
    this.db.exec("BEGIN IMMEDIATE;");
    try {
      const result = await fn();
      this.db.exec("COMMIT;");
      return result;
    } catch (err) {
      this.db.exec("ROLLBACK;");
      throw err;
    } finally {
      this.txDepth -= 1;
    }
  }

  private upsertFts(entityType: string, entityId: string, title: string, body: string): void {
    this.db
      .prepare("DELETE FROM search_index WHERE entity_type = ? AND entity_id = ?")
      .run(entityType, entityId);
    if (title || body) {
      this.db
        .prepare("INSERT INTO search_index (entity_type, entity_id, title, body) VALUES (?, ?, ?, ?)")
        .run(entityType, entityId, title, body);
    }
  }

  private removeFts(entityType: string, entityId: string): void {
    this.db
      .prepare("DELETE FROM search_index WHERE entity_type = ? AND entity_id = ?")
      .run(entityType, entityId);
  }

  private parseRows<T>(sql: string, params: Array<string | number | null> = []): T[] {
    const rows = this.db.prepare(sql).all(...params) as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as T);
  }

  async getProfile(): Promise<UserProfile> {
    const row = this.db.prepare("SELECT payload_json FROM user_profile LIMIT 1").get() as
      | { payload_json: string }
      | undefined;
    return row ? (JSON.parse(row.payload_json) as UserProfile) : createDefaultProfile();
  }

  async saveProfile(profile: UserProfile): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO user_profile (id, payload_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at",
      )
      .run(profile.id, JSON.stringify(profile), profile.updatedAt);
  }

  async listTasks(includeDeleted = false): Promise<Task[]> {
    return includeDeleted
      ? this.parseRows<Task>("SELECT payload_json FROM tasks ORDER BY priority_score DESC")
      : this.parseRows<Task>(
          "SELECT payload_json FROM tasks WHERE deleted_at IS NULL ORDER BY priority_score DESC",
        );
  }

  async getTask(id: string): Promise<Task | null> {
    const row = this.db.prepare("SELECT payload_json FROM tasks WHERE id = ?").get(id) as
      | { payload_json: string }
      | undefined;
    return row ? (JSON.parse(row.payload_json) as Task) : null;
  }

  async saveTask(task: Task): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO tasks (id, title, status, project_id, parent_task_id, goal_id, priority_score, due_at, deleted_at, payload_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           status = excluded.status,
           project_id = excluded.project_id,
           parent_task_id = excluded.parent_task_id,
           goal_id = excluded.goal_id,
           priority_score = excluded.priority_score,
           due_at = excluded.due_at,
           deleted_at = excluded.deleted_at,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`,
      )
      .run(
        task.id,
        task.title,
        task.status,
        task.projectId,
        task.parentTaskId,
        task.goalId,
        task.priorityScore,
        task.dueAt,
        task.deletedAt,
        JSON.stringify(task),
        task.updatedAt,
      );
    if (task.deletedAt) {
      this.removeFts("task", task.id);
    } else {
      this.upsertFts("task", task.id, task.title, `${task.description} ${task.sourceText} ${task.tags.join(" ")}`);
    }
  }

  async deleteTask(id: string): Promise<void> {
    this.db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
    this.removeFts("task", id);
  }

  async listDependencies(): Promise<TaskDependency[]> {
    return this.db
      .prepare(
        "SELECT id, predecessor_task_id as predecessorTaskId, successor_task_id as successorTaskId, created_at as createdAt FROM task_dependencies",
      )
      .all() as unknown as TaskDependency[];
  }

  async saveDependency(dep: TaskDependency): Promise<void> {
    this.db
      .prepare(
        "INSERT OR IGNORE INTO task_dependencies (id, predecessor_task_id, successor_task_id, created_at) VALUES (?, ?, ?, ?)",
      )
      .run(dep.id, dep.predecessorTaskId, dep.successorTaskId, dep.createdAt);
  }

  async deleteDependency(id: string): Promise<void> {
    this.db.prepare("DELETE FROM task_dependencies WHERE id = ?").run(id);
  }

  async listProjects(includeDeleted = false): Promise<Project[]> {
    return includeDeleted
      ? this.parseRows<Project>("SELECT payload_json FROM projects")
      : this.parseRows<Project>("SELECT payload_json FROM projects WHERE deleted_at IS NULL");
  }

  async saveProject(project: Project): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO projects (id, name, goal_id, status, deleted_at, payload_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name, goal_id=excluded.goal_id, status=excluded.status, deleted_at=excluded.deleted_at, payload_json=excluded.payload_json, updated_at=excluded.updated_at`,
      )
      .run(
        project.id,
        project.name,
        project.goalId,
        project.status,
        project.deletedAt,
        JSON.stringify(project),
        project.updatedAt,
      );
    if (project.deletedAt) this.removeFts("project", project.id);
    else this.upsertFts("project", project.id, project.name, `${project.category} ${project.description}`);
  }

  async listEvents(includeDeleted = false): Promise<CalendarEvent[]> {
    return includeDeleted
      ? this.parseRows<CalendarEvent>("SELECT payload_json FROM calendar_events ORDER BY start_at")
      : this.parseRows<CalendarEvent>(
          "SELECT payload_json FROM calendar_events WHERE deleted_at IS NULL ORDER BY start_at",
        );
  }

  async saveEvent(event: CalendarEvent): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO calendar_events (id, title, start_at, end_at, is_fixed, is_locked, deleted_at, payload_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET title=excluded.title, start_at=excluded.start_at, end_at=excluded.end_at, is_fixed=excluded.is_fixed, is_locked=excluded.is_locked, deleted_at=excluded.deleted_at, payload_json=excluded.payload_json, updated_at=excluded.updated_at`,
      )
      .run(
        event.id,
        event.title,
        event.startAt,
        event.endAt,
        event.isFixed ? 1 : 0,
        event.isLocked ? 1 : 0,
        event.deletedAt,
        JSON.stringify(event),
        event.updatedAt,
      );
  }

  async deleteEvent(id: string): Promise<void> {
    this.db.prepare("DELETE FROM calendar_events WHERE id = ?").run(id);
  }

  async listTimeBlocks(): Promise<TimeBlock[]> {
    return this.parseRows<TimeBlock>("SELECT payload_json FROM time_blocks ORDER BY start_at");
  }

  async saveTimeBlock(block: TimeBlock): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO time_blocks (id, task_id, event_id, start_at, end_at, is_locked, payload_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET task_id=excluded.task_id, event_id=excluded.event_id, start_at=excluded.start_at, end_at=excluded.end_at, is_locked=excluded.is_locked, payload_json=excluded.payload_json, updated_at=excluded.updated_at`,
      )
      .run(
        block.id,
        block.taskId,
        block.eventId,
        block.startAt,
        block.endAt,
        block.isLocked ? 1 : 0,
        JSON.stringify(block),
        block.updatedAt,
      );
  }

  async deleteTimeBlock(id: string): Promise<void> {
    this.db.prepare("DELETE FROM time_blocks WHERE id = ?").run(id);
  }

  async replaceTimeBlocksForDate(dateISO: string, blocks: TimeBlock[]): Promise<void> {
    await this.transaction(async () => {
      this.db.prepare("DELETE FROM time_blocks WHERE start_at LIKE ?").run(`${dateISO}%`);
      for (const block of blocks) {
        await this.saveTimeBlock(block);
      }
    });
  }

  async listAvailabilityRules(): Promise<AvailabilityRule[]> {
    return this.parseRows<AvailabilityRule>("SELECT payload_json FROM availability_rules");
  }
  async saveAvailabilityRule(rule: AvailabilityRule): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO availability_rules (id, day_of_week, payload_json) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET day_of_week=excluded.day_of_week, payload_json=excluded.payload_json",
      )
      .run(rule.id, rule.dayOfWeek, JSON.stringify(rule));
  }

  async listGoals(): Promise<Goal[]> {
    return this.parseRows<Goal>("SELECT payload_json FROM goals");
  }
  async saveGoal(goal: Goal): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO goals (id, title, status, payload_json, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, status=excluded.status, payload_json=excluded.payload_json, updated_at=excluded.updated_at",
      )
      .run(goal.id, goal.title, goal.status, JSON.stringify(goal), goal.updatedAt);
  }

  async listMilestones(): Promise<Milestone[]> {
    return this.parseRows<Milestone>("SELECT payload_json FROM milestones");
  }
  async saveMilestone(milestone: Milestone): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO milestones (id, goal_id, payload_json) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET goal_id=excluded.goal_id, payload_json=excluded.payload_json",
      )
      .run(milestone.id, milestone.goalId, JSON.stringify(milestone));
  }

  async listHabits(): Promise<Habit[]> {
    return this.parseRows<Habit>("SELECT payload_json FROM habits");
  }
  async saveHabit(habit: Habit): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO habits (id, title, payload_json) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, payload_json=excluded.payload_json",
      )
      .run(habit.id, habit.title, JSON.stringify(habit));
  }

  async listHabitEntries(): Promise<HabitEntry[]> {
    return this.parseRows<HabitEntry>("SELECT payload_json FROM habit_entries");
  }
  async saveHabitEntry(entry: HabitEntry): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO habit_entries (id, habit_id, date_iso, payload_json) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload_json=excluded.payload_json",
      )
      .run(entry.id, entry.habitId, entry.dateISO, JSON.stringify(entry));
  }

  async listCommitments(): Promise<Commitment[]> {
    return this.parseRows<Commitment>("SELECT payload_json FROM commitments");
  }
  async saveCommitment(commitment: Commitment): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO commitments (id, title, status, due_at, contact_id, project_id, task_id, payload_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET title=excluded.title, status=excluded.status, due_at=excluded.due_at, contact_id=excluded.contact_id, project_id=excluded.project_id, task_id=excluded.task_id, payload_json=excluded.payload_json, updated_at=excluded.updated_at`,
      )
      .run(
        commitment.id,
        commitment.title,
        commitment.status,
        commitment.dueAt,
        commitment.contactId,
        commitment.projectId,
        commitment.taskId,
        JSON.stringify(commitment),
        commitment.updatedAt,
      );
    this.upsertFts(
      "commitment",
      commitment.id,
      commitment.title,
      `${commitment.counterparty} ${commitment.description}`,
    );
  }

  async listFollowUps(): Promise<FollowUp[]> {
    return this.parseRows<FollowUp>("SELECT payload_json FROM follow_ups ORDER BY due_at");
  }
  async saveFollowUp(followUp: FollowUp): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO follow_ups (id, commitment_id, due_at, status, payload_json, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET due_at=excluded.due_at, status=excluded.status, payload_json=excluded.payload_json, updated_at=excluded.updated_at",
      )
      .run(
        followUp.id,
        followUp.commitmentId,
        followUp.dueAt,
        followUp.status,
        JSON.stringify(followUp),
        followUp.updatedAt,
      );
  }

  async listContacts(): Promise<Contact[]> {
    return this.parseRows<Contact>("SELECT payload_json FROM contacts");
  }
  async saveContact(contact: Contact): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO contacts (id, name, payload_json) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, payload_json=excluded.payload_json",
      )
      .run(contact.id, contact.name, JSON.stringify(contact));
    this.upsertFts("contact", contact.id, contact.name, `${contact.role} ${contact.organization} ${contact.notes}`);
  }

  async listNotes(includeDeleted = false): Promise<Note[]> {
    return includeDeleted
      ? this.parseRows<Note>("SELECT payload_json FROM notes")
      : this.parseRows<Note>("SELECT payload_json FROM notes WHERE deleted_at IS NULL");
  }
  async saveNote(note: Note): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO notes (id, title, deleted_at, payload_json, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, deleted_at=excluded.deleted_at, payload_json=excluded.payload_json, updated_at=excluded.updated_at",
      )
      .run(note.id, note.title, note.deletedAt, JSON.stringify(note), note.updatedAt);
    if (note.deletedAt) this.removeFts("note", note.id);
    else this.upsertFts("note", note.id, note.title, note.content);
  }

  async listDecisions(): Promise<Decision[]> {
    return this.parseRows<Decision>("SELECT payload_json FROM decisions ORDER BY decided_at DESC");
  }
  async saveDecision(decision: Decision): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO decisions (id, title, payload_json, decided_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, payload_json=excluded.payload_json",
      )
      .run(decision.id, decision.title, JSON.stringify(decision), decision.decidedAt);
    this.upsertFts("decision", decision.id, decision.title, decision.rationale);
  }

  async listAttachments(): Promise<Attachment[]> {
    return this.parseRows<Attachment>("SELECT payload_json FROM attachments");
  }
  async saveAttachment(attachment: Attachment): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO attachments (id, checksum_sha256, payload_json, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload_json=excluded.payload_json",
      )
      .run(attachment.id, attachment.checksumSha256, JSON.stringify(attachment), attachment.createdAt);
  }

  async listConversations(): Promise<Conversation[]> {
    return this.parseRows<Conversation>("SELECT payload_json FROM conversations ORDER BY updated_at DESC");
  }
  async saveConversation(conversation: Conversation): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO conversations (id, title, created_at, updated_at, payload_json) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, updated_at=excluded.updated_at, payload_json=excluded.payload_json",
      )
      .run(
        conversation.id,
        conversation.title,
        conversation.createdAt,
        conversation.updatedAt,
        JSON.stringify(conversation),
      );
  }
  async deleteConversation(id: string): Promise<void> {
    this.db.prepare("DELETE FROM conversations WHERE id = ?").run(id);
  }

  async listMessages(conversationId?: string): Promise<Message[]> {
    return conversationId
      ? this.parseRows<Message>(
          "SELECT payload_json FROM messages WHERE conversation_id = ? ORDER BY created_at",
          [conversationId],
        )
      : this.parseRows<Message>("SELECT payload_json FROM messages ORDER BY created_at");
  }
  async saveMessage(message: Message): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO messages (id, conversation_id, role, created_at, payload_json) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload_json=excluded.payload_json",
      )
      .run(message.id, message.conversationId, message.role, message.createdAt, JSON.stringify(message));
  }
  async deleteMessagesForConversation(conversationId: string): Promise<void> {
    this.db.prepare("DELETE FROM messages WHERE conversation_id = ?").run(conversationId);
  }

  async listMemories(includeDeleted = false): Promise<MemoryItem[]> {
    return includeDeleted
      ? this.parseRows<MemoryItem>("SELECT payload_json FROM memory_items")
      : this.parseRows<MemoryItem>("SELECT payload_json FROM memory_items WHERE deleted_at IS NULL");
  }
  async saveMemory(memory: MemoryItem): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO memory_items (id, category, deleted_at, payload_json, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET category=excluded.category, deleted_at=excluded.deleted_at, payload_json=excluded.payload_json, updated_at=excluded.updated_at",
      )
      .run(memory.id, memory.category, memory.deletedAt, JSON.stringify(memory), memory.updatedAt);
    if (memory.deletedAt) this.removeFts("memory", memory.id);
    else this.upsertFts("memory", memory.id, memory.category, memory.content);
  }

  async listReminders(): Promise<Reminder[]> {
    return this.parseRows<Reminder>("SELECT payload_json FROM reminders ORDER BY trigger_at");
  }
  async saveReminder(reminder: Reminder): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO reminders (id, logical_key, target_type, target_id, trigger_at, status, payload_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET trigger_at=excluded.trigger_at, status=excluded.status, payload_json=excluded.payload_json, updated_at=excluded.updated_at`,
      )
      .run(
        reminder.id,
        reminder.logicalKey,
        reminder.targetType,
        reminder.targetId,
        reminder.triggerAt,
        reminder.status,
        JSON.stringify(reminder),
        reminder.updatedAt,
      );
  }
  async findReminderByLogicalKey(logicalKey: string): Promise<Reminder | null> {
    const row = this.db
      .prepare("SELECT payload_json FROM reminders WHERE logical_key = ?")
      .get(logicalKey) as { payload_json: string } | undefined;
    return row ? (JSON.parse(row.payload_json) as Reminder) : null;
  }

  async listFocusSessions(): Promise<FocusSession[]> {
    return this.parseRows<FocusSession>("SELECT payload_json FROM focus_sessions ORDER BY started_at DESC");
  }
  async saveFocusSession(session: FocusSession): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO focus_sessions (id, task_id, status, started_at, payload_json) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET status=excluded.status, payload_json=excluded.payload_json",
      )
      .run(session.id, session.taskId, session.status, session.startedAt, JSON.stringify(session));
  }

  async listAuditEvents(limit = 200): Promise<AuditEvent[]> {
    return this.parseRows<AuditEvent>(
      "SELECT payload_json FROM audit_events ORDER BY timestamp DESC LIMIT ?",
      [limit],
    );
  }
  async appendAuditEvent(event: AuditEvent): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO audit_events (id, actor, entity_type, entity_id, timestamp, payload_json) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(event.id, event.actor, event.entityType, event.entityId, event.timestamp, JSON.stringify(event));
  }

  async listOutboxEvents(): Promise<OutboxEvent[]> {
    return this.parseRows<OutboxEvent>("SELECT payload_json FROM outbox_events ORDER BY created_at");
  }
  async saveOutboxEvent(event: OutboxEvent): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO outbox_events (id, type, dedup_key, status, created_at, payload_json)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(dedup_key) DO UPDATE SET status=excluded.status, payload_json=excluded.payload_json`,
      )
      .run(event.id, event.type, event.dedupKey, event.status, event.createdAt, JSON.stringify(event));
  }

  async listRelationships(): Promise<EntityRelationship[]> {
    return this.parseRows<EntityRelationship>("SELECT payload_json FROM entity_relationships");
  }
  async saveRelationship(rel: EntityRelationship): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO entity_relationships (id, source_id, target_id, relation, payload_json) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload_json=excluded.payload_json",
      )
      .run(rel.id, rel.sourceId, rel.targetId, rel.relation, JSON.stringify(rel));
  }
  async deleteRelationship(id: string): Promise<void> {
    this.db.prepare("DELETE FROM entity_relationships WHERE id = ?").run(id);
  }

  async listProposals(): Promise<ScheduleProposal[]> {
    return this.parseRows<ScheduleProposal>(
      "SELECT payload_json FROM schedule_proposals ORDER BY created_at DESC",
    );
  }
  async saveProposal(proposal: ScheduleProposal): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO schedule_proposals (id, date_iso, status, created_at, payload_json) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET status=excluded.status, payload_json=excluded.payload_json",
      )
      .run(proposal.id, proposal.dateISO, proposal.status, proposal.createdAt, JSON.stringify(proposal));
  }

  async search(query: string): Promise<SearchHit[]> {
    const cleaned = query.replace(/[^\p{L}\p{N}\s]/gu, " ").trim();
    if (!cleaned) return [];
    const matchExpr = cleaned
      .split(/\s+/)
      .filter(Boolean)
      .map((term) => `${term}*`)
      .join(" AND ");
    try {
      const rows = this.db
        .prepare(
          "SELECT entity_type as entityType, entity_id as id, title, snippet(search_index, 3, '', '', '…', 20) as snippet, -bm25(search_index) as score FROM search_index WHERE search_index MATCH ? ORDER BY bm25(search_index) LIMIT 40",
        )
        .all(matchExpr) as unknown as SearchHit[];
      return rows;
    } catch {
      return [];
    }
  }

  async exportSnapshot(): Promise<TrackerSnapshotData> {
    return {
      profile: await this.getProfile(),
      tasks: await this.listTasks(true),
      dependencies: await this.listDependencies(),
      projects: await this.listProjects(true),
      events: await this.listEvents(true),
      timeBlocks: await this.listTimeBlocks(),
      availabilityRules: await this.listAvailabilityRules(),
      goals: await this.listGoals(),
      milestones: await this.listMilestones(),
      habits: await this.listHabits(),
      habitEntries: await this.listHabitEntries(),
      commitments: await this.listCommitments(),
      followUps: await this.listFollowUps(),
      contacts: await this.listContacts(),
      notes: await this.listNotes(true),
      decisions: await this.listDecisions(),
      attachments: await this.listAttachments(),
      conversations: await this.listConversations(),
      messages: await this.listMessages(),
      memories: await this.listMemories(true),
      reminders: await this.listReminders(),
      focusSessions: await this.listFocusSessions(),
      auditEvents: await this.listAuditEvents(10000),
      relationships: await this.listRelationships(),
      proposals: await this.listProposals(),
    };
  }

  async restoreSnapshot(snapshot: TrackerSnapshotData): Promise<void> {
    await this.transaction(async () => {
      const tables = [
        "search_index",
        "schedule_proposals",
        "entity_relationships",
        "outbox_events",
        "audit_events",
        "focus_sessions",
        "reminders",
        "memory_items",
        "messages",
        "conversations",
        "attachments",
        "decisions",
        "notes",
        "follow_ups",
        "commitments",
        "contacts",
        "habit_entries",
        "habits",
        "milestones",
        "availability_rules",
        "time_blocks",
        "calendar_events",
        "task_dependencies",
        "tasks",
        "projects",
        "goals",
        "user_profile",
      ];
      for (const table of tables) {
        this.db.exec(`DELETE FROM ${table};`);
      }

      await this.saveProfile(snapshot.profile);
      for (const g of snapshot.goals) await this.saveGoal(g);
      for (const p of snapshot.projects) await this.saveProject(p);
      for (const c of snapshot.contacts) await this.saveContact(c);
      // Insert root tasks before subtasks so FK constraint holds.
      const orderedTasks = [...snapshot.tasks].sort((a, b) =>
        (a.parentTaskId ? 1 : 0) - (b.parentTaskId ? 1 : 0),
      );
      for (const t of orderedTasks) await this.saveTask(t);
      for (const d of snapshot.dependencies) await this.saveDependency(d);
      for (const e of snapshot.events) await this.saveEvent(e);
      for (const b of snapshot.timeBlocks) await this.saveTimeBlock(b);
      for (const r of snapshot.availabilityRules) await this.saveAvailabilityRule(r);
      for (const m of snapshot.milestones) await this.saveMilestone(m);
      for (const h of snapshot.habits) await this.saveHabit(h);
      for (const he of snapshot.habitEntries) await this.saveHabitEntry(he);
      for (const cm of snapshot.commitments) await this.saveCommitment(cm);
      for (const f of snapshot.followUps) await this.saveFollowUp(f);
      for (const n of snapshot.notes) await this.saveNote(n);
      for (const dec of snapshot.decisions) await this.saveDecision(dec);
      for (const att of snapshot.attachments) await this.saveAttachment(att);
      for (const conv of snapshot.conversations) await this.saveConversation(conv);
      for (const msg of snapshot.messages) await this.saveMessage(msg);
      for (const mem of snapshot.memories) await this.saveMemory(mem);
      for (const rem of snapshot.reminders) await this.saveReminder(rem);
      for (const fs of snapshot.focusSessions) await this.saveFocusSession(fs);
      for (const ae of snapshot.auditEvents) await this.appendAuditEvent(ae);
      for (const rel of snapshot.relationships) await this.saveRelationship(rel);
      for (const prop of snapshot.proposals) await this.saveProposal(prop);
    });
  }

  async getStorageStats(lastBackupAt: string | null = null): Promise<StorageStats> {
    const snapshot = await this.exportSnapshot();
    const encoded = new TextEncoder().encode(JSON.stringify(snapshot)).byteLength;
    return {
      adapter: "sqlite",
      estimatedBytes: encoded,
      quotaBytes: null,
      recordCounts: computeRecordCounts(snapshot),
      lastBackupAt,
      warnings: [],
    };
  }

  async checkIntegrity(): Promise<{ ok: boolean; details: string }> {
    const row = this.db.prepare("PRAGMA integrity_check;").get() as { integrity_check: string };
    const fkIssues = this.db.prepare("PRAGMA foreign_key_check;").all();
    const ok = row.integrity_check === "ok" && fkIssues.length === 0;
    return {
      ok,
      details: ok
        ? "SQLite PRAGMA integrity_check=ok, foreign_key_check=0 issues"
        : `integrity=${row.integrity_check}, fkIssues=${fkIssues.length}`,
    };
  }
}
