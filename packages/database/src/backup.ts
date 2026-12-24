import { TrackerError, type SearchHit, type TrackerSnapshotData } from "@tracker/domain";
import { BackupEnvelopeV1Schema, type BackupEnvelopeV1 } from "@tracker/contracts";
import { createDefaultProfile } from "@tracker/repositories";

export function createEmptySnapshot(timezone = "Asia/Kolkata"): TrackerSnapshotData {
  return {
    profile: createDefaultProfile(timezone),
    tasks: [],
    dependencies: [],
    projects: [],
    events: [],
    timeBlocks: [],
    availabilityRules: [],
    goals: [],
    milestones: [],
    habits: [],
    habitEntries: [],
    commitments: [],
    followUps: [],
    contacts: [],
    notes: [],
    decisions: [],
    attachments: [],
    conversations: [],
    messages: [],
    memories: [],
    reminders: [],
    focusSessions: [],
    auditEvents: [],
    relationships: [],
    proposals: [],
  };
}

export async function computeSha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function createBackupEnvelope(
  snapshot: TrackerSnapshotData,
): Promise<BackupEnvelopeV1> {
  // Never include plaintext secrets; profile contains only display metadata & flags.
  const canonicalData = JSON.stringify(snapshot);
  const checksumSha256 = await computeSha256Hex(canonicalData);
  return {
    format: "tracker.backup",
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    checksumSha256,
    data: JSON.parse(canonicalData) as Record<string, unknown>,
  };
}

export async function verifyAndParseBackupEnvelope(
  rawJson: string,
): Promise<TrackerSnapshotData> {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawJson);
  } catch (err) {
    throw new TrackerError("VALIDATION_ERROR", "Backup file is not valid JSON.", err);
  }

  const envelopeResult = BackupEnvelopeV1Schema.safeParse(parsedJson);
  if (!envelopeResult.success) {
    throw new TrackerError(
      "VALIDATION_ERROR",
      "Backup envelope failed schema validation.",
      envelopeResult.error.flatten(),
    );
  }

  const envelope = envelopeResult.data;
  const computed = await computeSha256Hex(JSON.stringify(envelope.data));
  if (computed !== envelope.checksumSha256) {
    throw new TrackerError(
      "CHECKSUM_MISMATCH",
      "Backup checksum verification failed. File may be corrupted or modified.",
      { expected: envelope.checksumSha256, actual: computed },
    );
  }

  const fallback = createEmptySnapshot();
  const data = envelope.data as Partial<TrackerSnapshotData>;
  return {
    ...fallback,
    ...data,
    profile: data.profile ?? fallback.profile,
  };
}

export function searchSnapshotInMemory(
  snapshot: TrackerSnapshotData,
  rawQuery: string,
): SearchHit[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];
  const terms = query.split(/\s+/).filter(Boolean);

  const scoreText = (title: string, body: string): number => {
    const t = title.toLowerCase();
    const b = body.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (t.includes(term)) score += 3;
      if (b.includes(term)) score += 1;
    }
    return score;
  };

  const hits: SearchHit[] = [];

  for (const task of snapshot.tasks) {
    if (task.deletedAt) continue;
    const score = scoreText(task.title, `${task.description} ${task.sourceText} ${task.tags.join(" ")}`);
    if (score > 0) {
      hits.push({ entityType: "task", id: task.id, title: task.title, snippet: task.description || task.sourceText, score });
    }
  }
  for (const project of snapshot.projects) {
    if (project.deletedAt) continue;
    const score = scoreText(project.name, `${project.category} ${project.description}`);
    if (score > 0) {
      hits.push({ entityType: "project", id: project.id, title: project.name, snippet: project.description || project.category, score });
    }
  }
  for (const note of snapshot.notes) {
    if (note.deletedAt) continue;
    const score = scoreText(note.title, note.content);
    if (score > 0) {
      hits.push({ entityType: "note", id: note.id, title: note.title, snippet: note.content.slice(0, 140), score });
    }
  }
  for (const decision of snapshot.decisions) {
    const score = scoreText(decision.title, decision.rationale);
    if (score > 0) {
      hits.push({ entityType: "decision", id: decision.id, title: decision.title, snippet: decision.rationale.slice(0, 140), score });
    }
  }
  for (const commitment of snapshot.commitments) {
    const score = scoreText(commitment.title, `${commitment.counterparty} ${commitment.description}`);
    if (score > 0) {
      hits.push({ entityType: "commitment", id: commitment.id, title: commitment.title, snippet: `${commitment.counterparty} · ${commitment.status}`, score });
    }
  }
  for (const memory of snapshot.memories) {
    if (memory.deletedAt) continue;
    const score = scoreText(memory.category, memory.content);
    if (score > 0) {
      hits.push({ entityType: "memory", id: memory.id, title: `${memory.category} (${memory.confidence})`, snippet: memory.content.slice(0, 140), score });
    }
  }
  for (const contact of snapshot.contacts) {
    const score = scoreText(contact.name, `${contact.role} ${contact.organization} ${contact.notes}`);
    if (score > 0) {
      hits.push({ entityType: "contact", id: contact.id, title: contact.name, snippet: `${contact.role} ${contact.organization}`.trim(), score });
    }
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, 40);
}

export function computeRecordCounts(snapshot: TrackerSnapshotData): Record<string, number> {
  return {
    tasks: snapshot.tasks.filter((t) => !t.deletedAt).length,
    projects: snapshot.projects.filter((p) => !p.deletedAt).length,
    events: snapshot.events.filter((e) => !e.deletedAt).length,
    timeBlocks: snapshot.timeBlocks.length,
    commitments: snapshot.commitments.length,
    followUps: snapshot.followUps.length,
    goals: snapshot.goals.length,
    notes: snapshot.notes.filter((n) => !n.deletedAt).length,
    decisions: snapshot.decisions.length,
    conversations: snapshot.conversations.length,
    messages: snapshot.messages.length,
    memories: snapshot.memories.filter((m) => !m.deletedAt).length,
    reminders: snapshot.reminders.length,
    auditEvents: snapshot.auditEvents.length,
  };
}
