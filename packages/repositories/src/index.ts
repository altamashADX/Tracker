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

export interface TrackerStore {
  readonly adapterName: "sqlite" | "indexeddb" | "memory";

  init(): Promise<void>;
  close(): Promise<void>;
  transaction<T>(fn: () => Promise<T>): Promise<T>;

  getProfile(): Promise<UserProfile>;
  saveProfile(profile: UserProfile): Promise<void>;

  listTasks(includeDeleted?: boolean): Promise<Task[]>;
  getTask(id: string): Promise<Task | null>;
  saveTask(task: Task): Promise<void>;
  deleteTask(id: string): Promise<void>;

  listDependencies(): Promise<TaskDependency[]>;
  saveDependency(dep: TaskDependency): Promise<void>;
  deleteDependency(id: string): Promise<void>;

  listProjects(includeDeleted?: boolean): Promise<Project[]>;
  saveProject(project: Project): Promise<void>;

  listEvents(includeDeleted?: boolean): Promise<CalendarEvent[]>;
  saveEvent(event: CalendarEvent): Promise<void>;
  deleteEvent(id: string): Promise<void>;

  listTimeBlocks(): Promise<TimeBlock[]>;
  saveTimeBlock(block: TimeBlock): Promise<void>;
  deleteTimeBlock(id: string): Promise<void>;
  replaceTimeBlocksForDate(dateISO: string, blocks: TimeBlock[]): Promise<void>;

  listAvailabilityRules(): Promise<AvailabilityRule[]>;
  saveAvailabilityRule(rule: AvailabilityRule): Promise<void>;

  listGoals(): Promise<Goal[]>;
  saveGoal(goal: Goal): Promise<void>;

  listMilestones(): Promise<Milestone[]>;
  saveMilestone(milestone: Milestone): Promise<void>;

  listHabits(): Promise<Habit[]>;
  saveHabit(habit: Habit): Promise<void>;

  listHabitEntries(): Promise<HabitEntry[]>;
  saveHabitEntry(entry: HabitEntry): Promise<void>;

  listCommitments(): Promise<Commitment[]>;
  saveCommitment(commitment: Commitment): Promise<void>;

  listFollowUps(): Promise<FollowUp[]>;
  saveFollowUp(followUp: FollowUp): Promise<void>;

  listContacts(): Promise<Contact[]>;
  saveContact(contact: Contact): Promise<void>;

  listNotes(includeDeleted?: boolean): Promise<Note[]>;
  saveNote(note: Note): Promise<void>;

  listDecisions(): Promise<Decision[]>;
  saveDecision(decision: Decision): Promise<void>;

  listAttachments(): Promise<Attachment[]>;
  saveAttachment(attachment: Attachment): Promise<void>;

  listConversations(): Promise<Conversation[]>;
  saveConversation(conversation: Conversation): Promise<void>;
  deleteConversation(id: string): Promise<void>;

  listMessages(conversationId?: string): Promise<Message[]>;
  saveMessage(message: Message): Promise<void>;
  deleteMessagesForConversation(conversationId: string): Promise<void>;

  listMemories(includeDeleted?: boolean): Promise<MemoryItem[]>;
  saveMemory(memory: MemoryItem): Promise<void>;

  listReminders(): Promise<Reminder[]>;
  saveReminder(reminder: Reminder): Promise<void>;
  findReminderByLogicalKey(logicalKey: string): Promise<Reminder | null>;

  listFocusSessions(): Promise<FocusSession[]>;
  saveFocusSession(session: FocusSession): Promise<void>;

  listAuditEvents(limit?: number): Promise<AuditEvent[]>;
  appendAuditEvent(event: AuditEvent): Promise<void>;

  listOutboxEvents(): Promise<OutboxEvent[]>;
  saveOutboxEvent(event: OutboxEvent): Promise<void>;

  listRelationships(): Promise<EntityRelationship[]>;
  saveRelationship(rel: EntityRelationship): Promise<void>;
  deleteRelationship(id: string): Promise<void>;

  listProposals(): Promise<ScheduleProposal[]>;
  saveProposal(proposal: ScheduleProposal): Promise<void>;

  search(query: string): Promise<SearchHit[]>;
  exportSnapshot(): Promise<TrackerSnapshotData>;
  restoreSnapshot(snapshot: TrackerSnapshotData): Promise<void>;
  getStorageStats(lastBackupAt?: string | null): Promise<StorageStats>;
  checkIntegrity(): Promise<{ ok: boolean; details: string }>;
}

export function createDefaultProfile(timezone = "Asia/Kolkata"): UserProfile {
  const now = new Date().toISOString();
  return {
    id: "user_local_default",
    displayName: "You",
    timezone,
    workingHours: {
      startMinute: 8 * 60,
      endMinute: 20 * 60,
      daysOfWeek: [1, 2, 3, 4, 5, 6],
    },
    bufferMinutes: 10,
    quietHours: {
      enabled: true,
      startMinute: 22 * 60,
      endMinute: 7 * 60,
    },
    cloudAiEnabled: false,
    aiProviderLabel: "Local Deterministic Mode",
    syncEnabled: false,
    theme: "obsidian",
    reducedMotion: false,
    conversationRetentionLimit: 100,
    sampleDataLoaded: false,
    createdAt: now,
    updatedAt: now,
  };
}
