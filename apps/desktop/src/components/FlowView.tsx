import React, { useMemo, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, Lock, Plus, Sparkles, Unlock } from "lucide-react";
import { effectivePriority, type Task, type TrackerSnapshotData } from "@tracker/domain";
import { detectScheduleConflicts } from "@tracker/scheduling-engine";
import { PriorityBadge } from "@tracker/shared-ui";
import { formatTimeShort, todayISO } from "../lib/useTracker";

interface FlowViewProps {
  snapshot: TrackerSnapshotData;
  onAutoPlan: (dateISO: string) => void;
  onToggleLock: (blockId: string) => void;
  onRemoveBlock: (blockId: string) => void;
  onAddFixedEvent: (title: string, dateISO: string, startHHMM: string, endHHMM: string) => Promise<void>;
  onQuickScheduleTask: (task: Task, dateISO: string) => Promise<void>;
  onInspectTask: (task: Task) => void;
}

function shiftDate(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y!, (m ?? 1) - 1, d!);
  dt.setDate(dt.getDate() + delta);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

export function FlowView({
  snapshot,
  onAutoPlan,
  onToggleLock,
  onRemoveBlock,
  onAddFixedEvent,
  onQuickScheduleTask,
  onInspectTask,
}: FlowViewProps) {
  const [mode, setMode] = useState<"day" | "week" | "agenda">("day");
  const [dateISO, setDateISO] = useState(todayISO());
  const [evtTitle, setEvtTitle] = useState("");
  const [evtStart, setEvtStart] = useState("14:00");
  const [evtEnd, setEvtEnd] = useState("15:00");

  const conflicts = useMemo(
    () =>
      detectScheduleConflicts(
        dateISO,
        snapshot.events,
        snapshot.timeBlocks,
        snapshot.tasks,
        snapshot.profile.workingHours,
      ),
    [dateISO, snapshot.events, snapshot.timeBlocks, snapshot.tasks, snapshot.profile.workingHours],
  );

  const dayItems = useMemo(() => {
    const events = snapshot.events
      .filter((e) => !e.deletedAt && e.startAt.startsWith(dateISO))
      .map((e) => ({
        kind: "event" as const,
        id: e.id,
        title: e.title,
        startAt: e.startAt,
        endAt: e.endAt,
        isLocked: e.isFixed || e.isLocked,
        taskId: null as string | null,
      }));
    const blocks = snapshot.timeBlocks
      .filter((b) => b.startAt.startsWith(dateISO))
      .map((b) => ({
        kind: "block" as const,
        id: b.id,
        title: b.title,
        startAt: b.startAt,
        endAt: b.endAt,
        isLocked: b.isLocked,
        taskId: b.taskId,
      }));
    return [...events, ...blocks].sort((a, b) => a.startAt.localeCompare(b.startAt));
  }, [dateISO, snapshot.events, snapshot.timeBlocks]);

  const scheduledTaskIds = new Set(snapshot.timeBlocks.map((b) => b.taskId).filter(Boolean));
  const unscheduled = snapshot.tasks.filter(
    (t) =>
      !t.deletedAt &&
      !t.parentTaskId &&
      t.status !== "completed" &&
      t.status !== "cancelled" &&
      t.status !== "archived" &&
      !scheduledTaskIds.has(t.id),
  );

  const hours = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];

  async function handleAddEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!evtTitle.trim()) return;
    await onAddFixedEvent(evtTitle.trim(), dateISO, evtStart, evtEnd);
    setEvtTitle("");
  }

  return (
    <div className="page-wrap">
      <header className="space-header">
        <div>
          <h1 className="space-title">Flow</h1>
          <p className="space-sub">Your time, organised around fixed commitments.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ display: "flex", border: "1px solid var(--tr-border)", borderRadius: "var(--tr-radius-sm)", overflow: "hidden" }}>
            {(["day", "week", "agenda"] as const).map((m) => (
              <button
                key={m}
                className="btn btn-sm"
                style={{
                  border: "none",
                  borderRadius: 0,
                  background: mode === m ? "var(--tr-accent)" : "transparent",
                  color: mode === m ? "var(--tr-accent-ink)" : "var(--tr-text-secondary)",
                }}
                onClick={() => setMode(m)}
              >
                {m[0]!.toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button className="icon-btn" aria-label="Previous day" onClick={() => setDateISO((d) => shiftDate(d, -1))}>
              <ChevronLeft size={16} />
            </button>
            <span className="mono-meta" style={{ padding: "0 8px" }}>
              {dateISO}
            </span>
            <button className="icon-btn" aria-label="Next day" onClick={() => setDateISO((d) => shiftDate(d, 1))}>
              <ChevronRight size={16} />
            </button>
          </div>
          <button className="btn btn-primary btn-sm" id="btn-flow-autoplan" onClick={() => onAutoPlan(dateISO)}>
            <Sparkles size={14} />
            Auto Plan &amp; Diff
          </button>
        </div>
      </header>

      {conflicts.length > 0 && (
        <div className="surface-card" style={{ borderColor: "var(--tr-alert)", background: "var(--tr-alert-soft)", padding: 14 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600, color: "var(--tr-alert)", fontSize: 13 }}>
            <AlertCircle size={16} />
            {conflicts.length} scheduling conflict{conflicts.length > 1 ? "s" : ""} detected
          </div>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12.5 }}>
            {conflicts.map((c) => (
              <li key={c.id}>{c.message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flow-grid">
        <section className="surface-card">
          {mode === "day" && (
            <div>
              {hours.map((hour) => {
                const slotItems = dayItems.filter((item) => new Date(item.startAt).getHours() === hour);
                return (
                  <div className="timeline-row" key={hour}>
                    <div className="timeline-hour">{`${String(hour).padStart(2, "0")}:00`}</div>
                    <div className="timeline-slot-list">
                      {slotItems.map((item) => (
                        <div
                          key={item.id}
                          className={`timeline-block ${item.kind === "event" ? "fixed" : item.isLocked ? "" : "active-lime"}`}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: 13.5 }}>{item.title}</div>
                            <div className="mono-meta">
                              {formatTimeShort(item.startAt)}–{formatTimeShort(item.endAt)} · {item.kind === "event" ? "FIXED EVENT" : item.isLocked ? "LOCKED" : "FLEXIBLE"}
                            </div>
                          </div>
                          {item.kind === "block" ? (
                            <div style={{ display: "flex", gap: 6 }}>
                              <button
                                className="btn btn-sm"
                                style={{ background: "rgba(11,14,16,0.12)", borderColor: "transparent", color: "inherit" }}
                                aria-label={item.isLocked ? "Unlock block" : "Lock block"}
                                onClick={() => onToggleLock(item.id)}
                              >
                                {item.isLocked ? <Lock size={13} /> : <Unlock size={13} />}
                              </button>
                              <button
                                className="btn btn-sm"
                                style={{ background: "rgba(11,14,16,0.12)", borderColor: "transparent", color: "inherit" }}
                                onClick={() => onRemoveBlock(item.id)}
                              >
                                Remove
                              </button>
                            </div>
                          ) : (
                            <Lock size={14} opacity={0.7} />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {mode === "week" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
              {Array.from({ length: 7 }, (_, i) => shiftDate(dateISO, i)).map((d) => {
                const count =
                  snapshot.events.filter((e) => !e.deletedAt && e.startAt.startsWith(d)).length +
                  snapshot.timeBlocks.filter((b) => b.startAt.startsWith(d)).length;
                return (
                  <button
                    key={d}
                    className="stat-tile"
                    style={{ flexDirection: "column", alignItems: "flex-start", gap: 6 }}
                    onClick={() => {
                      setDateISO(d);
                      setMode("day");
                    }}
                  >
                    <span className="mono-meta">{d}</span>
                    <span style={{ fontWeight: 600 }}>{count} scheduled</span>
                  </button>
                );
              })}
            </div>
          )}

          {mode === "agenda" && (
            <div className="task-list">
              {dayItems.length === 0 ? (
                <div className="empty-state">No events or blocks scheduled for {dateISO}.</div>
              ) : (
                dayItems.map((item) => (
                  <div className="timeline-block" key={item.id}>
                    <span className="mono-meta">
                      {formatTimeShort(item.startAt)}–{formatTimeShort(item.endAt)}
                    </span>
                    <span style={{ flex: 1, fontWeight: 500 }}>{item.title}</span>
                    <span className={`tag ${item.kind === "event" ? "" : "lime"}`}>
                      {item.kind === "event" ? "Fixed" : item.isLocked ? "Locked" : "Task"}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="surface-card">
            <h2 className="card-title" style={{ marginBottom: 10 }}>Add Fixed Event</h2>
            <p className="card-subtitle" style={{ marginBottom: 12 }}>
              Fixed events are never moved by Auto Plan (AT-007).
            </p>
            <form onSubmit={handleAddEvent} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <input
                className="input"
                id="fixed-event-title"
                placeholder="e.g. Client call"
                value={evtTitle}
                onChange={(e) => setEvtTitle(e.target.value)}
              />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <input className="input" type="time" value={evtStart} onChange={(e) => setEvtStart(e.target.value)} />
                <input className="input" type="time" value={evtEnd} onChange={(e) => setEvtEnd(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-sm" id="btn-add-fixed-event">
                <Plus size={14} /> Lock Event on {dateISO}
              </button>
            </form>
          </section>

          <section className="surface-card">
            <h2 className="card-title" style={{ marginBottom: 6 }}>Unscheduled Queue</h2>
            <p className="card-subtitle" style={{ marginBottom: 12 }}>
              {unscheduled.length} task{unscheduled.length === 1 ? "" : "s"} awaiting a time block
            </p>
            <div className="task-list">
              {unscheduled.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--tr-text-muted)" }}>All active tasks are scheduled.</div>
              ) : (
                unscheduled.map((task) => (
                  <div className="task-row" key={task.id} style={{ border: "1px solid var(--tr-border)" }}>
                    <button className="task-row-title" onClick={() => onInspectTask(task)}>
                      {task.title}
                    </button>
                    <PriorityBadge level={effectivePriority(task)} />
                    <button className="btn btn-sm" onClick={() => onQuickScheduleTask(task, dateISO)}>
                      Place
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
