import React, { useMemo, useState } from "react";
import {
  Check,
  Edit3,
  Flame,
  Handshake,
  NotebookPen,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import type {
  Commitment,
  FollowUp,
  Goal,
  Habit,
  Note,
  TrackerSnapshotData,
} from "@tracker/domain";
import { todayISO } from "../lib/useTracker";

export type VaultSection = "commitments" | "goals" | "notes";

interface VaultViewProps {
  snapshot: TrackerSnapshotData;
  initialSection?: VaultSection;
  onCreateCommitment: (input: {
    title: string;
    counterparty: string;
    direction: "owed_by_me" | "owed_to_me";
    dueAt: string | null;
    projectId: string | null;
  }) => Promise<void>;
  onUpdateCommitmentStatus: (id: string, status: Commitment["status"]) => Promise<void>;
  onRenegotiateCommitment: (id: string, newDueAt: string | null, note: string) => Promise<void>;
  onCreateFollowUp: (input: { commitmentId: string; nextAction: string; dueAt: string }) => Promise<void>;
  onUpdateFollowUpStatus: (id: string, status: FollowUp["status"]) => Promise<void>;
  onCreateGoal: (input: { title: string; category: string; description: string; targetDate: string | null }) => Promise<void>;
  onUpdateGoalStatus: (id: string, status: Goal["status"]) => Promise<void>;
  onCreateMilestone: (input: { goalId: string; title: string }) => Promise<void>;
  onToggleMilestone: (id: string) => Promise<void>;
  onCreateHabit: (input: { title: string; frequency: Habit["frequency"]; targetMinutes: number }) => Promise<void>;
  onToggleHabitForDate: (habitId: string, dateISO: string) => Promise<void>;
  onCreateNote: (title: string, content: string, tags: string[], projectId: string | null) => Promise<void>;
  onUpdateNote: (id: string, patch: { title: string; content: string; tags: string[] }) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onCreateDecision: (title: string, rationale: string, projectId: string | null) => Promise<void>;
}

function getLastNDays(n: number): string[] {
  const pad = (x: number) => String(x).padStart(2, "0");
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
  }
  return out;
}

function dateInputToIso(dateStr: string): string | null {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 18, 0, 0, 0).toISOString();
}

export function VaultView(props: VaultViewProps) {
  const { snapshot } = props;
  const [section, setSection] = useState<VaultSection>(props.initialSection ?? "commitments");

  // Sync if caller switches section (e.g. clicking Attention tile -> Commitments)
  React.useEffect(() => {
    if (props.initialSection) setSection(props.initialSection);
  }, [props.initialSection]);

  const openCommitmentsCount = snapshot.commitments.filter(
    (c) => c.status === "active" || c.status === "waiting" || c.status === "pending_approval" || c.status === "renegotiated",
  ).length;
  const activeGoalsCount = snapshot.goals.filter((g) => g.status === "active").length;
  const notesCount = snapshot.notes.filter((n) => !n.deletedAt).length;

  return (
    <div className="page-wrap">
      <header className="space-header">
        <div>
          <h1 className="space-title">Vault</h1>
          <p className="space-sub">Commitments, long-term direction, habits, and personal knowledge — stored locally.</p>
        </div>
        <div className="subtabs" role="tablist" aria-label="Vault sections">
          <button
            role="tab"
            id="vault-tab-commitments"
            aria-selected={section === "commitments"}
            className={`btn btn-sm ${section === "commitments" ? "btn-primary" : ""}`}
            onClick={() => setSection("commitments")}
          >
            <Handshake size={14} /> Commitments ({openCommitmentsCount})
          </button>
          <button
            role="tab"
            id="vault-tab-goals"
            aria-selected={section === "goals"}
            className={`btn btn-sm ${section === "goals" ? "btn-primary" : ""}`}
            onClick={() => setSection("goals")}
          >
            <Target size={14} /> Goals &amp; Habits ({activeGoalsCount})
          </button>
          <button
            role="tab"
            id="vault-tab-notes"
            aria-selected={section === "notes"}
            className={`btn btn-sm ${section === "notes" ? "btn-primary" : ""}`}
            onClick={() => setSection("notes")}
          >
            <NotebookPen size={14} /> Notes &amp; Decisions ({notesCount})
          </button>
        </div>
      </header>

      {section === "commitments" && <CommitmentsSection {...props} />}
      {section === "goals" && <GoalsHabitsSection {...props} />}
      {section === "notes" && <NotesDecisionsSection {...props} />}
    </div>
  );
}

function CommitmentsSection({
  snapshot,
  onCreateCommitment,
  onUpdateCommitmentStatus,
  onRenegotiateCommitment,
  onCreateFollowUp,
  onUpdateFollowUpStatus,
}: VaultViewProps) {
  const [filter, setFilter] = useState<"all" | "owed_by_me" | "owed_to_me" | "overdue" | "fulfilled">("all");
  const [title, setTitle] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [direction, setDirection] = useState<"owed_by_me" | "owed_to_me">("owed_by_me");
  const [dueDate, setDueDate] = useState("");
  const [projectId, setProjectId] = useState("");
  const [renegId, setRenegId] = useState<string | null>(null);
  const [renegDate, setRenegDate] = useState("");
  const [renegNote, setRenegNote] = useState("");
  const [fuDraft, setFuDraft] = useState<Record<string, { text: string; date: string }>>({});

  const nowMs = Date.now();
  const projectMap = new Map(snapshot.projects.map((p) => [p.id, p.name]));

  const filtered = useMemo(() => {
    return snapshot.commitments
      .filter((c) => {
        if (filter === "owed_by_me") return c.direction === "owed_by_me" && c.status !== "fulfilled" && c.status !== "cancelled";
        if (filter === "owed_to_me") return c.direction === "owed_to_me" && c.status !== "fulfilled" && c.status !== "cancelled";
        if (filter === "fulfilled") return c.status === "fulfilled" || c.status === "cancelled";
        if (filter === "overdue") {
          return (
            c.status !== "fulfilled" &&
            c.status !== "cancelled" &&
            c.dueAt !== null &&
            new Date(c.dueAt).getTime() < nowMs
          );
        }
        return true;
      })
      .sort((a, b) => (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999"));
  }, [snapshot.commitments, filter, nowMs]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !counterparty.trim()) return;
    await onCreateCommitment({
      title: title.trim(),
      counterparty: counterparty.trim(),
      direction,
      dueAt: dateInputToIso(dueDate),
      projectId: projectId || null,
    });
    setTitle("");
    setCounterparty("");
    setDueDate("");
    setProjectId("");
  }

  return (
    <div className="flow-grid">
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(
            [
              ["all", "All"],
              ["owed_by_me", "Owed by me"],
              ["owed_to_me", "Waiting on others"],
              ["overdue", "Overdue"],
              ["fulfilled", "Resolved"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              className={`btn btn-sm ${filter === key ? "btn-primary" : ""}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">No commitments match this filter.</div>
        ) : (
          filtered.map((com) => {
            const isResolved = com.status === "fulfilled" || com.status === "cancelled";
            const isOverdue = !isResolved && com.dueAt !== null && new Date(com.dueAt).getTime() < nowMs;
            const followUps = snapshot.followUps.filter((f) => f.commitmentId === com.id);
            const draft = fuDraft[com.id] ?? { text: "", date: todayISO() };

            return (
              <article
                key={com.id}
                className="surface-card"
                style={{
                  borderColor: isOverdue ? "var(--tr-alert)" : "var(--tr-border)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div className="card-head" style={{ marginBottom: 0 }}>
                  <div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                      <span className={`tag ${com.direction === "owed_to_me" ? "ai" : "lime"}`}>
                        {com.direction === "owed_to_me" ? "Waiting on" : "Promised to"} {com.counterparty}
                      </span>
                      <span className={`tag ${isOverdue ? "alert" : ""}`}>{isOverdue ? "OVERDUE" : com.status}</span>
                      {com.projectId && projectMap.get(com.projectId) && (
                        <span className="tag">{projectMap.get(com.projectId)}</span>
                      )}
                    </div>
                    <h3 style={{ margin: 0, fontFamily: "var(--tr-font-display)", fontSize: 17 }}>{com.title}</h3>
                    {com.description && <p className="space-sub" style={{ fontSize: 12.5 }}>{com.description}</p>}
                    {com.renegotiationNote && (
                      <p className="mono-meta" style={{ marginTop: 4 }}>Note: {com.renegotiationNote}</p>
                    )}
                  </div>
                  {com.dueAt && <span className="mono-meta">Due {com.dueAt.slice(0, 10)}</span>}
                </div>

                {!isResolved && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button className="btn btn-primary btn-sm" onClick={() => void onUpdateCommitmentStatus(com.id, "fulfilled")}>
                      <Check size={13} /> Fulfill
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => void onUpdateCommitmentStatus(com.id, com.status === "waiting" ? "active" : "waiting")}
                    >
                      {com.status === "waiting" ? "Mark Active" : "Mark Waiting"}
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        setRenegId(renegId === com.id ? null : com.id);
                        setRenegDate(com.dueAt ? com.dueAt.slice(0, 10) : todayISO());
                        setRenegNote("");
                      }}
                    >
                      Renegotiate
                    </button>
                    <button className="btn btn-alert btn-sm" onClick={() => void onUpdateCommitmentStatus(com.id, "cancelled")}>
                      Cancel
                    </button>
                  </div>
                )}

                {renegId === com.id && (
                  <div style={{ display: "grid", gridTemplateColumns: "150px 1fr auto", gap: 8, paddingTop: 6 }}>
                    <input className="input" type="date" value={renegDate} onChange={(e) => setRenegDate(e.target.value)} />
                    <input
                      className="input"
                      placeholder="Reason or new agreement..."
                      value={renegNote}
                      onChange={(e) => setRenegNote(e.target.value)}
                    />
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={async () => {
                        await onRenegotiateCommitment(com.id, dateInputToIso(renegDate), renegNote);
                        setRenegId(null);
                      }}
                    >
                      Save
                    </button>
                  </div>
                )}

                <div style={{ borderTop: "1px solid var(--tr-border)", paddingTop: 10 }}>
                  <div className="mono-meta" style={{ marginBottom: 6 }}>Follow-ups ({followUps.length})</div>
                  {followUps.map((f) => {
                    const done = f.status === "done";
                    return (
                      <div key={f.id} className="task-row" style={{ padding: "6px 0" }}>
                        <button
                          className={`check-btn ${done ? "checked" : ""}`}
                          aria-label={`Toggle follow-up ${f.nextAction}`}
                          onClick={() => void onUpdateFollowUpStatus(f.id, done ? "open" : "done")}
                        >
                          {done && <Check size={12} strokeWidth={3} />}
                        </button>
                        <span className={`task-row-title ${done ? "done" : ""}`} style={{ fontSize: 12.5 }}>
                          {f.nextAction}
                        </span>
                        <span className="mono-meta">{f.dueAt.slice(0, 10)}</span>
                      </div>
                    );
                  })}
                  {!isResolved && (
                    <form
                      style={{ display: "grid", gridTemplateColumns: "1fr 140px auto", gap: 6, marginTop: 6 }}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!draft.text.trim()) return;
                        await onCreateFollowUp({
                          commitmentId: com.id,
                          nextAction: draft.text.trim(),
                          dueAt: dateInputToIso(draft.date) ?? new Date(Date.now() + 86400_000).toISOString(),
                        });
                        setFuDraft((prev) => ({ ...prev, [com.id]: { text: "", date: todayISO() } }));
                      }}
                    >
                      <input
                        className="input"
                        placeholder="Next follow-up action..."
                        value={draft.text}
                        onChange={(e) =>
                          setFuDraft((prev) => ({ ...prev, [com.id]: { ...draft, text: e.target.value } }))
                        }
                      />
                      <input
                        className="input"
                        type="date"
                        value={draft.date}
                        onChange={(e) =>
                          setFuDraft((prev) => ({ ...prev, [com.id]: { ...draft, date: e.target.value } }))
                        }
                      />
                      <button type="submit" className="btn btn-sm">Add</button>
                    </form>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      <section className="surface-card" style={{ height: "fit-content" }}>
        <h2 className="card-title" style={{ marginBottom: 4 }}>New Commitment</h2>
        <p className="card-subtitle" style={{ marginBottom: 14 }}>
          Tracked until fulfilled, renegotiated, or cancelled.
        </p>
        <form onSubmit={handleAdd} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input
            className="input"
            id="commitment-title-input"
            placeholder="What was promised?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className="input"
            id="commitment-counterparty-input"
            placeholder="Who? (e.g. Nirala, Dad, Vendor)"
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
          />
          <select className="select" value={direction} onChange={(e) => setDirection(e.target.value as "owed_by_me" | "owed_to_me")}>
            <option value="owed_by_me">Owed by me (I promised)</option>
            <option value="owed_to_me">Waiting on them (owed to me)</option>
          </select>
          <input className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <select className="select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Link to project (optional)</option>
            {snapshot.projects.filter((p) => !p.deletedAt).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <button type="submit" className="btn btn-primary btn-sm" id="commitment-submit">
            <Plus size={14} /> Track Commitment
          </button>
        </form>
      </section>
    </div>
  );
}

function GoalsHabitsSection({
  snapshot,
  onCreateGoal,
  onUpdateGoalStatus,
  onCreateMilestone,
  onToggleMilestone,
  onCreateHabit,
  onToggleHabitForDate,
}: VaultViewProps) {
  const [goalTitle, setGoalTitle] = useState("");
  const [goalCat, setGoalCat] = useState("Goals");
  const [goalDesc, setGoalDesc] = useState("");
  const [msDraft, setMsDraft] = useState<Record<string, string>>({});
  const [habitTitle, setHabitTitle] = useState("");
  const [habitFreq, setHabitFreq] = useState<Habit["frequency"]>("daily");
  const [habitMin, setHabitMin] = useState(20);

  const last7 = useMemo(() => getLastNDays(7), []);
  const today = todayISO();

  return (
    <div className="flow-grid">
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <section className="surface-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Habits &amp; Streaks</h2>
              <p className="card-subtitle">Last 7 days · computed locally from recorded entries</p>
            </div>
          </div>

          {snapshot.habits.length === 0 ? (
            <div className="empty-state">No habits tracked yet. Add one on the right.</div>
          ) : (
            <div className="task-list">
              {snapshot.habits.map((h) => {
                const entriesForHabit = snapshot.habitEntries.filter((e) => e.habitId === h.id && e.completed);
                const doneSet = new Set(entriesForHabit.map((e) => e.dateISO));
                const doneToday = doneSet.has(today);
                return (
                  <div
                    key={h.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 10,
                      padding: "10px 12px",
                      border: "1px solid var(--tr-border)",
                      borderRadius: "var(--tr-radius-sm)",
                      background: "var(--tr-bg-elevated)",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 180 }}>
                      <button
                        className={`check-btn ${doneToday ? "checked" : ""}`}
                        id={`habit-toggle-${h.id}`}
                        aria-label={`Mark ${h.title} done today`}
                        onClick={() => void onToggleHabitForDate(h.id, today)}
                      >
                        {doneToday && <Check size={13} strokeWidth={3} />}
                      </button>
                      <div>
                        <div style={{ fontSize: 13.5, fontWeight: 600 }}>{h.title}</div>
                        <div className="mono-meta">{h.frequency} · {h.targetMinutes}m</div>
                      </div>
                    </div>

                    <div className="habit-dots" aria-label={`7-day history for ${h.title}`}>
                      {last7.map((d) => (
                        <button
                          key={d}
                          title={d}
                          className={`habit-dot ${doneSet.has(d) ? "done" : ""}`}
                          aria-label={`${h.title} on ${d}: ${doneSet.has(d) ? "done" : "not done"}`}
                          onClick={() => void onToggleHabitForDate(h.id, d)}
                        />
                      ))}
                    </div>

                    <span className="tag lime">
                      <Flame size={12} /> {h.streak}d
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 className="card-title">Goals &amp; Milestones</h2>
          {snapshot.goals.length === 0 ? (
            <div className="empty-state">No goals added yet.</div>
          ) : (
            snapshot.goals.map((g) => {
              const milestones = snapshot.milestones.filter((m) => m.goalId === g.id);
              const doneMs = milestones.filter((m) => m.completedAt !== null).length;
              const pct = milestones.length > 0 ? Math.round((doneMs / milestones.length) * 100) : 0;

              return (
                <article key={g.id} className="surface-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div className="card-head" style={{ marginBottom: 0 }}>
                    <div>
                      <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                        <span className="tag ai">{g.category}</span>
                        <span className={`tag ${g.status === "achieved" ? "lime" : ""}`}>{g.status}</span>
                      </div>
                      <h3 style={{ margin: 0, fontFamily: "var(--tr-font-display)", fontSize: 17 }}>{g.title}</h3>
                      {g.description && <p className="space-sub" style={{ fontSize: 12.5 }}>{g.description}</p>}
                    </div>
                    <button
                      className="btn btn-sm"
                      onClick={() => void onUpdateGoalStatus(g.id, g.status === "achieved" ? "active" : "achieved")}
                    >
                      {g.status === "achieved" ? "Reopen" : "Mark Achieved"}
                    </button>
                  </div>

                  {milestones.length > 0 && (
                    <div>
                      <div className="mono-meta" style={{ marginBottom: 4 }}>
                        Milestones {doneMs}/{milestones.length} ({pct}%)
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )}

                  <div className="task-list">
                    {milestones.map((m) => {
                      const done = m.completedAt !== null;
                      return (
                        <div key={m.id} className="task-row" style={{ padding: "6px 0" }}>
                          <button
                            className={`check-btn ${done ? "checked" : ""}`}
                            onClick={() => void onToggleMilestone(m.id)}
                            aria-label={`Toggle milestone ${m.title}`}
                          >
                            {done && <Check size={12} strokeWidth={3} />}
                          </button>
                          <span className={`task-row-title ${done ? "done" : ""}`} style={{ fontSize: 13 }}>{m.title}</span>
                        </div>
                      );
                    })}
                  </div>

                  <form
                    style={{ display: "flex", gap: 6 }}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const val = (msDraft[g.id] ?? "").trim();
                      if (!val) return;
                      await onCreateMilestone({ goalId: g.id, title: val });
                      setMsDraft((prev) => ({ ...prev, [g.id]: "" }));
                    }}
                  >
                    <input
                      className="input"
                      placeholder="Add milestone checkpoint..."
                      value={msDraft[g.id] ?? ""}
                      onChange={(e) => setMsDraft((prev) => ({ ...prev, [g.id]: e.target.value }))}
                    />
                    <button type="submit" className="btn btn-sm">Add</button>
                  </form>
                </article>
              );
            })
          )}
        </section>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <section className="surface-card">
          <h2 className="card-title" style={{ marginBottom: 10 }}>Add Goal</h2>
          <form
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!goalTitle.trim()) return;
              await onCreateGoal({ title: goalTitle, category: goalCat, description: goalDesc, targetDate: null });
              setGoalTitle("");
              setGoalDesc("");
            }}
          >
            <input className="input" id="goal-title-input" placeholder="Outcome to reach..." value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} />
            <input className="input" placeholder="Category (Business, Study, Health...)" value={goalCat} onChange={(e) => setGoalCat(e.target.value)} />
            <textarea className="textarea" rows={2} placeholder="Why it matters (optional)" value={goalDesc} onChange={(e) => setGoalDesc(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm" id="goal-submit">
              <Plus size={14} /> Add Goal
            </button>
          </form>
        </section>

        <section className="surface-card">
          <h2 className="card-title" style={{ marginBottom: 10 }}>Add Habit</h2>
          <form
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!habitTitle.trim()) return;
              await onCreateHabit({ title: habitTitle, frequency: habitFreq, targetMinutes: habitMin });
              setHabitTitle("");
            }}
          >
            <input className="input" placeholder="Habit name..." value={habitTitle} onChange={(e) => setHabitTitle(e.target.value)} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 90px", gap: 8 }}>
              <select className="select" value={habitFreq} onChange={(e) => setHabitFreq(e.target.value as Habit["frequency"])}>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
              </select>
              <input className="input" type="number" min={5} max={240} value={habitMin} onChange={(e) => setHabitMin(Number(e.target.value))} />
            </div>
            <button type="submit" className="btn btn-sm">
              <Plus size={14} /> Add Habit
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

function NotesDecisionsSection({
  snapshot,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onCreateDecision,
}: VaultViewProps) {
  const [query, setQuery] = useState("");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteTags, setNoteTags] = useState("");
  const [noteProjectId, setNoteProjectId] = useState("");
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [decTitle, setDecTitle] = useState("");
  const [decRationale, setDecRationale] = useState("");
  const [decProjectId, setDecProjectId] = useState("");

  const q = query.trim().toLowerCase();
  const notes = snapshot.notes.filter((n) => {
    if (n.deletedAt) return false;
    if (!q) return true;
    return `${n.title} ${n.content} ${n.tags.join(" ")}`.toLowerCase().includes(q);
  });
  const decisions = snapshot.decisions.filter((d) => {
    if (!q) return true;
    return `${d.title} ${d.rationale}`.toLowerCase().includes(q);
  });
  const projectMap = new Map(snapshot.projects.map((p) => [p.id, p.name]));

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    const tags = noteTags
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (editingNote) {
      await onUpdateNote(editingNote.id, { title: noteTitle, content: noteContent, tags });
      setEditingNote(null);
    } else {
      await onCreateNote(noteTitle, noteContent, tags, noteProjectId || null);
    }
    setNoteTitle("");
    setNoteContent("");
    setNoteTags("");
    setNoteProjectId("");
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <input
        className="input"
        style={{ maxWidth: 340 }}
        placeholder="Search notes & decisions..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="flow-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h2 className="card-title">Notes ({notes.length})</h2>
            {notes.length === 0 ? (
              <div className="empty-state">No notes saved yet.</div>
            ) : (
              notes.map((n) => (
                <article key={n.id} className="surface-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div className="card-head" style={{ marginBottom: 0 }}>
                    <h3 style={{ margin: 0, fontFamily: "var(--tr-font-display)", fontSize: 16 }}>{n.title}</h3>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        className="icon-btn"
                        aria-label={`Edit ${n.title}`}
                        onClick={() => {
                          setEditingNote(n);
                          setNoteTitle(n.title);
                          setNoteContent(n.content);
                          setNoteTags(n.tags.join(", "));
                          setNoteProjectId(n.linkedEntityId ?? "");
                        }}
                      >
                        <Edit3 size={14} />
                      </button>
                      <button className="icon-btn" aria-label={`Delete ${n.title}`} onClick={() => void onDeleteNote(n.id)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, color: "var(--tr-text-secondary)", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                    {n.content}
                  </p>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {n.linkedEntityId && projectMap.get(n.linkedEntityId) && (
                      <span className="tag lime">{projectMap.get(n.linkedEntityId)}</span>
                    )}
                    {n.tags.map((t) => (
                      <span className="tag" key={t}>#{t}</span>
                    ))}
                  </div>
                </article>
              ))
            )}
          </section>

          <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h2 className="card-title">Decision Log ({decisions.length})</h2>
            {decisions.length === 0 ? (
              <div className="empty-state">No decisions recorded yet.</div>
            ) : (
              decisions.map((d) => (
                <article key={d.id} className="surface-card" style={{ borderLeft: "3px solid var(--tr-ai)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 4 }}>
                    <strong style={{ fontSize: 14.5 }}>{d.title}</strong>
                    <span className="mono-meta">{d.decidedAt.slice(0, 10)}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: "var(--tr-text-secondary)", lineHeight: 1.45 }}>{d.rationale}</p>
                  {d.projectId && projectMap.get(d.projectId) && (
                    <span className="tag ai" style={{ marginTop: 8 }}>{projectMap.get(d.projectId)}</span>
                  )}
                </article>
              ))
            )}
          </section>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="surface-card">
            <h2 className="card-title" style={{ marginBottom: 10 }}>{editingNote ? "Edit Note" : "New Note"}</h2>
            <form onSubmit={handleSaveNote} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <input className="input" id="note-title-input" placeholder="Title" value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} />
              <textarea className="textarea" rows={4} placeholder="Write note content..." value={noteContent} onChange={(e) => setNoteContent(e.target.value)} />
              <input className="input" placeholder="Tags (comma separated)" value={noteTags} onChange={(e) => setNoteTags(e.target.value)} />
              <select className="select" value={noteProjectId} onChange={(e) => setNoteProjectId(e.target.value)}>
                <option value="">Link to project (optional)</option>
                {snapshot.projects.filter((p) => !p.deletedAt).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="submit" className="btn btn-primary btn-sm" id="note-submit">
                  {editingNote ? "Save Changes" : "Save Note"}
                </button>
                {editingNote && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setEditingNote(null);
                      setNoteTitle("");
                      setNoteContent("");
                      setNoteTags("");
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="surface-card">
            <h2 className="card-title" style={{ marginBottom: 10 }}>Record Decision</h2>
            <form
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!decTitle.trim()) return;
                await onCreateDecision(decTitle, decRationale, decProjectId || null);
                setDecTitle("");
                setDecRationale("");
                setDecProjectId("");
              }}
            >
              <input className="input" placeholder="What did you decide?" value={decTitle} onChange={(e) => setDecTitle(e.target.value)} />
              <textarea className="textarea" rows={3} placeholder="Rationale and tradeoffs..." value={decRationale} onChange={(e) => setDecRationale(e.target.value)} />
              <select className="select" value={decProjectId} onChange={(e) => setDecProjectId(e.target.value)}>
                <option value="">Link to project (optional)</option>
                {snapshot.projects.filter((p) => !p.deletedAt).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <button type="submit" className="btn btn-sm">Log Decision</button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
