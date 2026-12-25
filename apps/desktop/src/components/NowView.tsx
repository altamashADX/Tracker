import React, { useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Play,
  Plus,
  Sparkles,
} from "lucide-react";
import { effectivePriority, type Task, type TrackerSnapshotData } from "@tracker/domain";
import { PriorityBadge, ProgressRing } from "@tracker/shared-ui";
import heroMountainsImg from "../assets/hero-mountains.jpg";
import missionGeometryImg from "../assets/mission-geometry.jpg";
import { formatTimeShort, todayISO } from "../lib/useTracker";

interface NowViewProps {
  snapshot: TrackerSnapshotData;
  onToggleComplete: (task: Task) => void;
  onStartFocus: (task: Task) => void;
  onInspectTask: (task: Task) => void;
  onQuickAdd: (rawText: string) => Promise<void>;
  onAutoPlan: (dateISO: string) => void;
  onOpenRecovery: (task: Task) => void;
  onOpenDayReplay: () => void;
  onOpenCommand: () => void;
  onLoadSample: () => void;
  onNavigate: (tab: "now" | "flow" | "atlas" | "assistant" | "vault" | "settings") => void;
  onOpenCommitments: () => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

export function NowView({
  snapshot,
  onToggleComplete,
  onStartFocus,
  onInspectTask,
  onQuickAdd,
  onAutoPlan,
  onOpenRecovery,
  onOpenDayReplay,
  onOpenCommand,
  onLoadSample,
  onNavigate,
  onOpenCommitments,
}: NowViewProps) {
  const [quickText, setQuickText] = useState("");
  const [adding, setAdding] = useState(false);

  const today = todayISO();
  const topTasks = snapshot.tasks.filter((t) => !t.deletedAt && !t.parentTaskId && t.status !== "archived" && t.status !== "cancelled");
  const openTasks = topTasks
    .filter((t) => t.status !== "completed")
    .sort((a, b) => effectivePriority(a) - effectivePriority(b) || b.priorityScore - a.priorityScore);
  const completedCount = topTasks.filter((t) => t.status === "completed").length;
  const totalCount = topTasks.length;
  const progressPct = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  const mission = openTasks.find((t) => t.status === "in_progress") ?? openTasks[0] ?? null;
  const criticalCount = openTasks.filter((t) => effectivePriority(t) <= 1).length;

  const nowMs = Date.now();
  const overdueTasks = openTasks.filter((t) => t.dueAt && new Date(t.dueAt).getTime() < nowMs);
  const openCommitments = snapshot.commitments.filter(
    (c) => c.status === "active" || c.status === "waiting" || c.status === "pending_approval",
  );

  const projectById = new Map(snapshot.projects.map((p) => [p.id, p]));

  const todayBlocks = [
    ...snapshot.events
      .filter((e) => !e.deletedAt && e.startAt.startsWith(today))
      .map((e) => ({ id: e.id, title: e.title, startAt: e.startAt, endAt: e.endAt, fixed: true, taskId: null as string | null })),
    ...snapshot.timeBlocks
      .filter((b) => b.startAt.startsWith(today))
      .map((b) => ({ id: b.id, title: b.title, startAt: b.startAt, endAt: b.endAt, fixed: b.isLocked, taskId: b.taskId })),
  ].sort((a, b) => a.startAt.localeCompare(b.startAt));

  const nextBlock = todayBlocks.find((b) => new Date(b.endAt).getTime() > nowMs) ?? todayBlocks[0] ?? null;

  const nowDate = new Date();
  const dow = nowDate.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
  const dom = nowDate.toLocaleDateString("en-US", { day: "2-digit", month: "short" }).toUpperCase();

  async function submitQuick(e: React.FormEvent) {
    e.preventDefault();
    if (!quickText.trim()) return;
    await onQuickAdd(quickText.trim());
    setQuickText("");
    setAdding(false);
  }

  return (
    <div className="page-wrap">
      {snapshot.profile.sampleDataLoaded && (
        <div className="sample-strip">
          <span>
            <strong>Sample Workspace</strong> — Showing editable demo items matching the Signal Brutalism moodboard.
          </span>
          <button className="btn btn-sm" onClick={() => onNavigate("settings")}>
            Manage Data
          </button>
        </div>
      )}

      <section className="hero-banner" aria-label="Daily greeting">
        <img src={heroMountainsImg} alt="" className="hero-bg-img" onError={(e) => { e.currentTarget.style.display = "none"; }} />
        <div className="hero-overlay" />
        <div className="hero-content">
          <h1 className="hero-title">
            {getGreeting()}, {snapshot.profile.displayName}.
          </h1>
          <p className="hero-sub">Here&apos;s what matters right now.</p>
        </div>
        <div className="hero-meta">
          <div className="date-chip">
            <div className="dow">{dow}</div>
            <div className="dom">{dom}</div>
          </div>
          <button className="btn btn-sm" onClick={onOpenDayReplay} id="btn-open-replay">
            Day Replay
          </button>
        </div>
      </section>

      {totalCount === 0 && todayBlocks.length === 0 ? (
        <section className="surface-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div>
            <h2 className="card-title">Ready for local-first capture</h2>
            <p className="hero-sub">
              No account or cloud AI required. Type a task naturally below — Tracker preserves your original text and refuses to invent ambiguous dates.
            </p>
          </div>
          <form onSubmit={submitQuick} style={{ display: "flex", gap: 10 }}>
            <input
              className="input"
              id="fresh-capture-input"
              placeholder='Try: "Draft client proposal 45m tomorrow P1 #work"'
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" id="fresh-capture-submit">
              Capture
            </button>
          </form>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <button className="btn" onClick={onLoadSample} id="btn-load-sample">
              Load sample workspace
            </button>
            <button className="btn" onClick={onOpenCommand}>
              Open Command Surface (Ctrl+K)
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="now-grid">
            <div className="now-left">
              {mission ? (
                <article className="mission-card" aria-label="Current mission">
                  <img src={missionGeometryImg} alt="" className="mission-art" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                  <span className="mission-kicker">CURRENT MISSION</span>
                  <div className="mission-body">
                    <h2 className="mission-title">{mission.title}</h2>
                    <div className="mission-meta">
                      <span>{mission.projectId ? projectById.get(mission.projectId)?.category ?? "Task" : "Inbox"}</span>
                      <span>·</span>
                      <PriorityBadge level={effectivePriority(mission)} />
                      <span>·</span>
                      <span className="mono-meta">{mission.estimatedMinutes} min</span>
                    </div>
                  </div>
                  <div className="mission-actions">
                    <button
                      className="play-cta"
                      id="btn-start-focus"
                      onClick={() => onStartFocus(mission)}
                    >
                      <span className="play-circle">
                        <Play size={16} fill="currentColor" />
                      </span>
                      Focus {mission.estimatedMinutes} min
                    </button>
                    <button className="btn btn-sm" onClick={() => onInspectTask(mission)} id="btn-mission-details">
                      Details
                    </button>
                  </div>
                </article>
              ) : (
                <article className="mission-card">
                  <span className="mission-kicker">QUEUE CLEAR</span>
                  <div className="mission-body">
                    <h2 className="mission-title">All top tasks completed.</h2>
                    <p className="hero-sub">Review tomorrow&apos;s plan or capture what is next.</p>
                  </div>
                  <div className="mission-actions">
                    <button className="btn btn-primary" onClick={onOpenCommand}>
                      Capture next task
                    </button>
                  </div>
                </article>
              )}

              <div className="stat-row">
                <button className="stat-tile" onClick={onOpenDayReplay} id="stat-progress">
                  <ProgressRing percent={progressPct} />
                  <div>
                    <div className="stat-label">Today&apos;s Progress</div>
                    <div className="stat-sub">
                      {completedCount} of {totalCount} completed
                    </div>
                  </div>
                </button>

                <button className="stat-tile" onClick={() => onNavigate("flow")} id="stat-nextup">
                  <CalendarClock size={22} color="var(--tr-accent)" style={{ flexShrink: 0 }} />
                  <div>
                    <div className="stat-label">Next Up</div>
                    <div className="stat-sub">
                      {nextBlock ? `${nextBlock.title} · ${formatTimeShort(nextBlock.startAt)}` : "Open capacity"}
                    </div>
                  </div>
                </button>

                <button
                  className="stat-tile"
                  id="stat-attention"
                  onClick={() => {
                    if (overdueTasks[0]) onOpenRecovery(overdueTasks[0]);
                    else onOpenCommitments();
                  }}
                >
                  <AlertTriangle size={22} color="var(--tr-alert)" style={{ flexShrink: 0 }} />
                  <div>
                    <div className="stat-label">Attention</div>
                    <div className="stat-sub">
                      {overdueTasks.length > 0
                        ? `${overdueTasks.length} overdue · ${openCommitments.length} promises`
                        : `${openCommitments.length} commitments active`}
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <section className="surface-card" aria-label="Today's tasks">
              <div className="card-head">
                <div>
                  <h2 className="card-title">Today</h2>
                  <p className="card-subtitle">
                    {totalCount} tasks · {criticalCount} critical
                  </p>
                </div>
                <button
                  className="icon-btn"
                  aria-label="Add task"
                  id="btn-today-quickadd"
                  onClick={() => setAdding((v) => !v)}
                >
                  <Plus size={16} />
                </button>
              </div>

              {adding && (
                <form onSubmit={submitQuick} style={{ display: "flex", gap: 6, marginBottom: 12 }}>
                  <input
                    className="input"
                    autoFocus
                    id="today-quickadd-input"
                    placeholder="Capture naturally (e.g. Review spec 30m today)"
                    value={quickText}
                    onChange={(e) => setQuickText(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-sm">
                    Add
                  </button>
                </form>
              )}

              <div className="task-list">
                {topTasks.slice(0, 7).map((task) => {
                  const done = task.status === "completed";
                  return (
                    <div className="task-row" key={task.id}>
                      <button
                        className={`check-btn ${done ? "checked" : ""}`}
                        aria-label={done ? `Mark ${task.title} incomplete` : `Complete ${task.title}`}
                        onClick={() => onToggleComplete(task)}
                      >
                        {done && <Check size={13} strokeWidth={3} />}
                      </button>
                      <button
                        className={`task-row-title ${done ? "done" : ""}`}
                        onClick={() => onInspectTask(task)}
                      >
                        {task.title}
                        {task.recurrence && task.recurrence !== "none" && (
                          <span className="tag" style={{ marginLeft: 8, fontSize: 10 }}>
                            ↻ {task.recurrence}
                          </span>
                        )}
                      </button>
                      <span className="mono-meta">{task.estimatedMinutes}m</span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <section className="surface-card" aria-label="Today's Flow ribbon">
            <div className="card-head" style={{ marginBottom: 6 }}>
              <div>
                <h2 className="card-title">Today&apos;s Flow</h2>
                <p className="card-subtitle">Fixed events are locked and never moved by Auto Plan.</p>
              </div>
              <button className="btn btn-sm" id="btn-auto-plan" onClick={() => onAutoPlan(today)}>
                <Sparkles size={14} color="var(--tr-ai)" />
                Auto Plan
              </button>
            </div>
            <div className="ribbon-scroll">
              {todayBlocks.length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--tr-text-muted)", padding: "8px 0" }}>
                  No blocks scheduled yet for today. Click Auto Plan to generate a Plan Diff proposal.
                </div>
              ) : (
                todayBlocks.map((b) => (
                  <button
                    key={b.id}
                    className={`ribbon-block ${b.taskId && mission && b.taskId === mission.id ? "highlight" : b.fixed ? "fixed" : ""}`}
                    onClick={() => onNavigate("flow")}
                  >
                    <div className="ribbon-time">{formatTimeShort(b.startAt)}</div>
                    <div className="ribbon-title">{b.title}</div>
                  </button>
                ))
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
