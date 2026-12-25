import React, { useEffect, useMemo, useState } from "react";
import { Check, Pause, Play, Search, Sparkles, Square, X } from "lucide-react";
import type { DayReplaySummary } from "@tracker/application";
import { effectivePriority, type PriorityLevel, type ScheduleProposal, type SearchHit, type Task, type TrackerSnapshotData } from "@tracker/domain";
import { PriorityBadge } from "@tracker/shared-ui";
import { parseNaturalCapture } from "@tracker/task-engine";
import focusCocoonImg from "../assets/focus-cocoon.jpg";
import { formatTimeShort } from "../lib/useTracker";

export function FocusCocoonOverlay({
  task,
  subtasks,
  onToggleSubtask,
  onExit,
  onFinish,
}: {
  task: Task;
  subtasks: Task[];
  onToggleSubtask: (sub: Task) => void;
  onExit: () => void;
  onFinish: (elapsedSeconds: number, markDone: boolean) => void;
}) {
  const totalSec = Math.max(60, task.estimatedMinutes * 60);
  const [remaining, setRemaining] = useState(totalSec);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((r) => (r > 0 ? r - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
  const ss = String(remaining % 60).padStart(2, "0");
  const elapsed = totalSec - remaining;

  return (
    <div className="focus-overlay" role="dialog" aria-modal="true" aria-label="Focus Cocoon">
      <div className="focus-left">
        <img src={focusCocoonImg} alt="" className="focus-bg" onError={(e) => { e.currentTarget.style.display = "none"; }} />
        <div className="focus-scrim" />
        <div style={{ position: "relative", zIndex: 1, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span className="mission-kicker">FOCUS COCOON</span>
          <button className="btn btn-sm" onClick={onExit} id="btn-focus-exit">
            <X size={14} /> Exit
          </button>
        </div>

        <div style={{ position: "relative", zIndex: 1 }}>
          <div className="focus-timer" aria-live="polite">
            {mm}:{ss}
          </div>
          <p style={{ margin: "12px 0 28px", fontSize: 16, color: "var(--tr-text-secondary)" }}>
            Deep Focus · {task.title}
          </p>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <button
              className="play-circle"
              style={{ width: 52, height: 52, border: "none", cursor: "pointer" }}
              aria-label={running ? "Pause timer" : "Resume timer"}
              onClick={() => setRunning((v) => !v)}
            >
              {running ? <Pause size={22} /> : <Play size={22} fill="currentColor" />}
            </button>
            <button
              className="btn"
              style={{ width: 52, height: 52, borderRadius: "50%", padding: 0 }}
              aria-label="Stop and save focus session"
              onClick={() => onFinish(elapsed, false)}
            >
              <Square size={18} />
            </button>
            <button className="btn btn-primary" onClick={() => onFinish(Math.max(60, elapsed), true)}>
              <Check size={16} /> Complete Mission
            </button>
          </div>
        </div>

        <div style={{ position: "relative", zIndex: 1, fontFamily: "var(--tr-font-mono)", fontSize: 11, color: "var(--tr-text-muted)" }}>
          Local focus tracking only · zero background surveillance
        </div>
      </div>

      <aside className="focus-right">
        <div>
          <h2 className="card-title" style={{ marginBottom: 4 }}>Focus Checklist</h2>
          <p className="card-subtitle" style={{ marginBottom: 18 }}>
            {subtasks.filter((s) => s.status === "completed").length} of {subtasks.length} complete
          </p>
          <div className="task-list">
            {subtasks.length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--tr-text-secondary)", lineHeight: 1.5 }}>
                {task.description || "Stay focused on the primary objective. Use Recovery Loop > Split to add subtasks."}
              </div>
            ) : (
              subtasks.map((sub) => {
                const done = sub.status === "completed";
                return (
                  <div className="task-row" key={sub.id}>
                    <button
                      className={`check-btn ${done ? "checked" : ""}`}
                      onClick={() => onToggleSubtask(sub)}
                      aria-label={`Toggle ${sub.title}`}
                    >
                      {done && <Check size={13} strokeWidth={3} />}
                    </button>
                    <span className={`task-row-title ${done ? "done" : ""}`}>{sub.title}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
        <button className="btn" onClick={onExit}>Return to NOW</button>
      </aside>
    </div>
  );
}

export function PlanDiffModal({
  proposal,
  onApply,
  onReject,
}: {
  proposal: ScheduleProposal;
  onApply: () => void;
  onReject: () => void;
}) {
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Plan Diff Proposal">
      <div className="modal" style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div className="card-head" style={{ flexShrink: 0 }}>
          <div>
            <span className="tag ai" style={{ marginBottom: 8 }}>
              <Sparkles size={12} /> Plan Diff · {proposal.dateISO}
            </span>
            <h2 className="card-title">Plan Adjustment</h2>
            <p className="space-sub">{proposal.rationale}</p>
          </div>
          <button className="icon-btn" aria-label="Close" onClick={onReject}>
            <X size={16} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", minHeight: 0, paddingRight: 2 }}>
          <div className="diff-grid">
            <div className="diff-col">
              <div className="mono-meta" style={{ marginBottom: 10, fontWeight: 600 }}>Current Plan</div>
              {proposal.diff.map((d) => (
                <div key={d.taskId} style={{ padding: "6px 0", borderBottom: "1px solid var(--tr-border)", fontSize: 12.5 }}>
                  <span className="mono-meta" style={{ marginRight: 8 }}>
                    {d.previousStartAt ? formatTimeShort(d.previousStartAt) : "Unsched"}
                  </span>
                  <span>{d.taskTitle}</span>
                </div>
              ))}
            </div>
            <div className="diff-col">
              <div className="mono-meta" style={{ marginBottom: 10, fontWeight: 600 }}>Proposed Plan</div>
              {proposal.diff.map((d) => (
                <div key={d.taskId} style={{ padding: "6px 0", borderBottom: "1px solid var(--tr-border)", fontSize: 12.5, display: "flex", justifyContent: "space-between", gap: 6 }}>
                  <span>
                    <span className="mono-meta" style={{ marginRight: 8 }}>
                      {d.proposedStartAt ? formatTimeShort(d.proposedStartAt) : "Fits later"}
                    </span>
                    {d.taskTitle}
                  </span>
                  <span className={`tag ${d.action === "unscheduled" ? "alert" : d.action === "kept" ? "" : "lime"}`}>
                    {d.action}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {proposal.conflicts.length > 0 && (
            <div style={{ padding: 10, borderRadius: "var(--tr-radius-sm)", background: "var(--tr-alert-soft)", color: "var(--tr-alert)", fontSize: 12, marginBottom: 14 }}>
              {proposal.conflicts.map((c) => (
                <div key={c.id}>{c.message}</div>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, flexShrink: 0, paddingTop: 14, borderTop: "1px solid var(--tr-border)" }}>
          <button className="btn btn-primary" id="btn-apply-plan" onClick={onApply}>
            <Check size={15} /> Apply Plan
          </button>
          <button className="btn" id="btn-keep-plan" onClick={onReject}>
            Keep Current
          </button>
        </div>
      </div>
    </div>
  );
}

export function DayReplayModal({
  replay,
  onClose,
}: {
  replay: DayReplaySummary;
  onClose: () => void;
}) {
  const maxVal = Math.max(60, ...replay.hourlyFocus.map((h) => Math.max(h.planned, h.actual)));
  const w = 480;
  const h = 150;
  const padX = 24;
  const stepX = (w - padX * 2) / Math.max(1, replay.hourlyFocus.length - 1);

  const toPath = (values: number[]) =>
    values
      .map((val, i) => {
        const x = padX + i * stepX;
        const y = h - 20 - (val / maxVal) * (h - 40);
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  const plannedPath = toPath(replay.hourlyFocus.map((p) => p.planned));
  const areaPath = `${plannedPath} L${w - padX},${h - 20} L${padX},${h - 20} Z`;

  const fmtMin = (m: number) => `${Math.floor(m / 60)} h ${m % 60} m`;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Day Replay">
      <div className="modal">
        <div className="card-head">
          <div>
            <h2 className="card-title">Day Replay · {replay.dateISO}</h2>
            <p className="card-subtitle">Computed from local task completions &amp; explicit focus sessions.</p>
          </div>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: 180, marginBottom: 14 }}>
          <defs>
            <linearGradient id="replayFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c5ed68" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#c5ed68" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill="url(#replayFill)" />
          <path d={plannedPath} fill="none" stroke="var(--tr-accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path
            d={toPath(replay.hourlyFocus.map((p) => p.actual))}
            fill="none"
            stroke="var(--tr-ai)"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          {replay.hourlyFocus.map((p, i) => (
            <text
              key={p.hourLabel}
              x={padX + i * stepX}
              y={h - 4}
              textAnchor="middle"
              fill="var(--tr-text-muted)"
              fontSize="10"
              fontFamily="var(--tr-font-mono)"
            >
              {p.hourLabel.slice(0, 2)}
            </text>
          ))}
        </svg>

        <div style={{ display: "grid", gap: 8, fontSize: 13.5 }}>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--tr-border)" }}>
            <span><span style={{ color: "var(--tr-accent)", marginRight: 8 }}>●</span>Planned</span>
            <strong className="mono-meta">{fmtMin(replay.plannedMinutes)}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--tr-border)" }}>
            <span><span style={{ color: "var(--tr-text)", marginRight: 8 }}>●</span>Completed ({replay.completedTasks}/{replay.totalTasks})</span>
            <strong className="mono-meta">{fmtMin(replay.completedMinutes)}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--tr-border)" }}>
            <span><span style={{ color: "var(--tr-ai)", marginRight: 8 }}>●</span>Tracked Focus</span>
            <strong className="mono-meta">{fmtMin(replay.focusMinutes)}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0" }}>
            <span><span style={{ color: "var(--tr-alert)", marginRight: 8 }}>●</span>Interruptions</span>
            <strong className="mono-meta">{replay.interruptions}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RecoveryLoopModal({
  task,
  onRecover,
  onClose,
}: {
  task: Task;
  onRecover: (action: "keep" | "move" | "split" | "drop") => void;
  onClose: () => void;
}) {
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Recovery Loop">
      <div className="modal" style={{ maxWidth: 480 }}>
        <div className="card-head">
          <div>
            <span className="tag alert" style={{ marginBottom: 8 }}>Recovery Loop</span>
            <h2 className="card-title">{task.title}</h2>
            <p className="space-sub">Unfinished work is never silently dropped or pushed forever.</p>
          </div>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 12 }}>
          <button className="btn" onClick={() => onRecover("keep")}>Keep on today</button>
          <button className="btn btn-primary" onClick={() => onRecover("move")}>Move +1 day</button>
          <button className="btn" onClick={() => onRecover("split")}>Split into 2 subtasks</button>
          <button className="btn btn-alert" onClick={() => onRecover("drop")}>Drop / Archive</button>
        </div>
      </div>
    </div>
  );
}

export function TaskDetailModal({
  task,
  snapshot,
  onClose,
  onOverridePriority,
  onUpdateRecurrence,
  onStartFocus,
  onOpenRecovery,
  onToggleComplete,
}: {
  task: Task;
  snapshot: TrackerSnapshotData;
  onClose: () => void;
  onOverridePriority: (level: PriorityLevel | null) => void;
  onUpdateRecurrence: (recurrence: "none" | "daily" | "weekdays" | "weekly" | "monthly") => void;
  onStartFocus: () => void;
  onOpenRecovery: () => void;
  onToggleComplete: () => void;
}) {
  const subtasks = snapshot.tasks.filter((t) => !t.deletedAt && t.parentTaskId === task.id);
  const done = task.status === "completed";

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Task Details">
      <div className="modal">
        <div className="card-head">
          <div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <PriorityBadge level={effectivePriority(task)} />
              <span className="tag">{task.status}</span>
              <span className="mono-meta">Score {task.priorityScore}</span>
            </div>
            <h2 className="card-title">{task.title}</h2>
          </div>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {task.description && <p style={{ fontSize: 13.5, color: "var(--tr-text-secondary)", lineHeight: 1.5 }}>{task.description}</p>}

        <div style={{ marginTop: 14, padding: 12, borderRadius: "var(--tr-radius-sm)", background: "var(--tr-bg-elevated)", border: "1px solid var(--tr-border)" }}>
          <div className="mono-meta" style={{ marginBottom: 6 }}>Original source text:</div>
          <div style={{ fontSize: 12.5 }}>{task.sourceText}</div>
        </div>

        <div style={{ marginTop: 16 }}>
          <div className="mono-meta" style={{ marginBottom: 8 }}>Priority factors:</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {task.priorityFactors.map((f) => (
              <span key={f.code} className="tag">
                {f.label} ({f.delta >= 0 ? `+${f.delta}` : f.delta})
              </span>
            ))}
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          <div className="mono-meta" style={{ marginBottom: 8 }}>Manual override:</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <button
                key={lvl}
                className={`btn btn-sm ${task.priorityOverride === lvl ? "btn-primary" : ""}`}
                onClick={() => onOverridePriority(lvl)}
              >
                P{lvl}
              </button>
            ))}
            <button className="btn btn-sm" onClick={() => onOverridePriority(null)}>
              Auto (P{task.prioritySuggested})
            </button>
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          <div className="mono-meta" style={{ marginBottom: 8 }}>Repeat schedule:</div>
          <select
            className="select"
            id="task-recurrence-select"
            style={{ maxWidth: 200 }}
            value={task.recurrence ?? "none"}
            onChange={(e) => onUpdateRecurrence(e.target.value as "none" | "daily" | "weekdays" | "weekly" | "monthly")}
          >
            <option value="none">Does not repeat</option>
            <option value="daily">Daily</option>
            <option value="weekdays">Weekdays (Mon–Fri)</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>

        {subtasks.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <div className="mono-meta" style={{ marginBottom: 6 }}>Subtasks ({subtasks.length}):</div>
            {subtasks.map((s) => (
              <div key={s.id} style={{ padding: "5px 0", fontSize: 13, color: s.status === "completed" ? "var(--tr-text-muted)" : "var(--tr-text)" }}>
                {s.status === "completed" ? "✓ " : "○ "}
                {s.title}
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", gap: 8, marginTop: 22, flexWrap: "wrap" }}>
          <button className="btn btn-primary" onClick={onStartFocus}>
            <Play size={14} /> Start Focus
          </button>
          <button className="btn" onClick={onToggleComplete}>
            {done ? "Reopen" : "Mark Complete"}
          </button>
          <button className="btn" onClick={onOpenRecovery}>
            Recovery Loop
          </button>
        </div>
      </div>
    </div>
  );
}

export function UniversalCommandModal({
  onClose,
  onCapture,
  onSearch,
  onNavigate,
}: {
  onClose: () => void;
  onCapture: (rawText: string) => Promise<void>;
  onSearch: (q: string) => Promise<SearchHit[]>;
  onNavigate: (tab: "now" | "flow" | "atlas" | "assistant" | "vault" | "settings") => void;
}) {
  const [text, setText] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);

  const preview = useMemo(() => (text.trim() ? parseNaturalCapture(text) : null), [text]);

  useEffect(() => {
    if (!text.trim()) {
      setHits([]);
      return;
    }
    let active = true;
    void onSearch(text).then((r) => {
      if (active) setHits(r.slice(0, 5));
    });
    return () => {
      active = false;
    };
  }, [text, onSearch]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await onCapture(text.trim());
    onClose();
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Universal Command Surface" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <form onSubmit={submit} style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <Search size={18} color="var(--tr-text-muted)" />
          <input
            autoFocus
            className="input"
            id="command-surface-input"
            placeholder='Capture task ("Send quote to Nirala 30m tomorrow P1") or search...'
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm" id="command-surface-submit">
            Capture
          </button>
        </form>

        {preview && (
          <div style={{ marginTop: 14, padding: 12, borderRadius: "var(--tr-radius-sm)", background: "var(--tr-bg-elevated)", border: "1px solid var(--tr-border)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <strong style={{ fontSize: 13 }}>{preview.kind === "commitment" ? "Commitment + Task" : "Task"}: {preview.title}</strong>
              <span className="mono-meta">{preview.estimatedMinutes}m</span>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
              {preview.priorityOverride !== null && <PriorityBadge level={preview.priorityOverride} />}
              {preview.dueAt && <span className="tag lime">Due {preview.dueAt.slice(0, 16).replace("T", " ")}</span>}
              {preview.recurrence !== "none" && <span className="tag ai">↻ {preview.recurrence}</span>}
              {preview.tags.map((tag) => (
                <span className="tag" key={tag}>#{tag}</span>
              ))}
              {preview.ambiguousDate && (
                <span className="tag alert">{preview.ambiguityQuestion}</span>
              )}
            </div>
          </div>
        )}

        {hits.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div className="mono-meta" style={{ marginBottom: 6 }}>Local search matches</div>
            {hits.map((h) => (
              <div key={`${h.entityType}:${h.id}`} style={{ padding: "6px 0", borderBottom: "1px solid var(--tr-border)", fontSize: 13 }}>
                <span className="tag" style={{ marginRight: 8 }}>{h.entityType}</span>
                <strong>{h.title}</strong>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 16, paddingTop: 12, borderTop: "1px solid var(--tr-border)" }}>
          {(["now", "flow", "atlas", "assistant", "vault", "settings"] as const).map((tab) => (
            <button
              key={tab}
              className="btn btn-sm"
              onClick={() => {
                onNavigate(tab);
                onClose();
              }}
            >
              Go to {tab.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SyncConflictModal({
  localTasksCount,
  remoteTasksCount,
  remoteRevision,
  remoteUpdatedAt,
  onKeepLocal,
  onUseRemote,
  onExportBackup,
}: {
  localTasksCount: number;
  remoteTasksCount: number;
  remoteRevision: number;
  remoteUpdatedAt: string;
  onKeepLocal: () => void;
  onUseRemote: () => void;
  onExportBackup: () => void;
}) {
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Sync Conflict">
      <div className="modal" style={{ maxWidth: 520 }}>
        <div className="card-head">
          <div>
            <span className="tag alert" style={{ marginBottom: 8 }}>Sync Conflict</span>
            <h2 className="card-title">Two devices diverged</h2>
            <p className="space-sub">
              Tracker paused sync so nothing gets silently overwritten. Choose which workspace version to keep.
            </p>
          </div>
        </div>

        <div className="diff-grid">
          <div className="diff-col">
            <div className="mono-meta" style={{ fontWeight: 600, marginBottom: 6 }}>This Device (Local)</div>
            <div style={{ fontSize: 13.5 }}>{localTasksCount} task record(s)</div>
          </div>
          <div className="diff-col">
            <div className="mono-meta" style={{ fontWeight: 600, marginBottom: 6 }}>Cloud (Rev {remoteRevision})</div>
            <div style={{ fontSize: 13.5 }}>{remoteTasksCount} task record(s)</div>
            <div className="mono-meta" style={{ marginTop: 4 }}>{remoteUpdatedAt.slice(0, 16).replace("T", " ")}</div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 14 }}>
          <button className="btn btn-primary" onClick={onKeepLocal}>Keep Local</button>
          <button className="btn" onClick={onUseRemote}>Use Cloud</button>
        </div>
        <button className="btn btn-sm" style={{ width: "100%", marginTop: 10 }} onClick={onExportBackup}>
          Download Local Backup First (SHA-256)
        </button>
      </div>
    </div>
  );
}
