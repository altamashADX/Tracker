import React, { useEffect, useState } from "react";
import {
  Calendar,
  Home,
  Inbox,
  Layers,
  Network,
  Search,
  Settings,
  Sparkles,
} from "lucide-react";
import type { PriorityLevel, ScheduleProposal, Task } from "@tracker/domain";
import { TrackerLogo } from "@tracker/shared-ui";
import { AssistantView } from "./components/AssistantView";
import { AtlasView } from "./components/AtlasView";
import { FlowView } from "./components/FlowView";
import { NowView } from "./components/NowView";
import {
  DayReplayModal,
  FocusCocoonOverlay,
  PlanDiffModal,
  RecoveryLoopModal,
  SyncConflictModal,
  TaskDetailModal,
  UniversalCommandModal,
} from "./components/Overlays";
import { SettingsView } from "./components/SettingsView";
import { VaultView, type VaultSection } from "./components/VaultView";
import {
  loadAiApiKey,
  loadAiConfig,
  runAssistantTurn,
  saveAiApiKey,
  saveAiConfig,
  type AiProviderConfig,
} from "./lib/aiProvider";
import { useBrowserNotifications } from "./lib/useNotifications";
import { usePwa } from "./lib/usePwa";
import { useSupabaseSync } from "./lib/useSync";
import { todayISO, useTracker } from "./lib/useTracker";

type SpaceTab = "now" | "flow" | "atlas" | "assistant" | "vault" | "settings";

export function App() {
  const { ready, service, snapshot, stats, dayReplay, storageError, refresh } = useTracker();
  const pwa = usePwa();
  const [tab, setTab] = useState<SpaceTab>("now");
  const [vaultSection, setVaultSection] = useState<VaultSection>("commitments");
  const [aiConfig, setAiConfig] = useState<AiProviderConfig>(() => loadAiConfig());
  const [aiApiKey, setAiApiKey] = useState<string>(() => loadAiApiKey());
  const [commandOpen, setCommandOpen] = useState(false);
  const [replayOpen, setReplayOpen] = useState(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [focusSessionId, setFocusSessionId] = useState<string | null>(null);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [recoveryTaskId, setRecoveryTaskId] = useState<string | null>(null);
  const [proposal, setProposal] = useState<ScheduleProposal | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  };

  const notifications = useBrowserNotifications({
    service,
    snapshot,
    refresh,
    onNotice: showToast,
  });

  const sync = useSupabaseSync({
    snapshot,
    isOnline: pwa.isOnline,
    applyPulledSnapshot: async (pulled) => {
      if (!service) return;
      await service.applySyncedSnapshot(pulled);
      await refresh();
    },
    onNotice: showToast,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
      } else if (e.key === "Escape") {
        setCommandOpen(false);
        setReplayOpen(false);
        setDetailTaskId(null);
        setRecoveryTaskId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!ready || !snapshot || !service) {
    return (
      <div style={{ height: "100vh", display: "grid", placeItems: "center", background: "var(--tr-bg)", color: "var(--tr-text-secondary)", fontFamily: "var(--tr-font-mono)", fontSize: 13 }}>
        Initializing local database…
      </div>
    );
  }

  const inboxCount = snapshot.tasks.filter(
    (t) => !t.deletedAt && !t.parentTaskId && (t.status === "inbox" || t.status === "ready"),
  ).length;
  const focusTask = focusTaskId ? snapshot.tasks.find((t) => t.id === focusTaskId) ?? null : null;
  const detailTask = detailTaskId ? snapshot.tasks.find((t) => t.id === detailTaskId) ?? null : null;
  const recoveryTask = recoveryTaskId ? snapshot.tasks.find((t) => t.id === recoveryTaskId) ?? null : null;

  async function handleQuickAdd(rawText: string) {
    const outcome = await service!.captureInput(rawText);
    await refresh();
    showToast(
      outcome.needsClarification
        ? `Saved "${outcome.task?.title}" — ${outcome.parsed.ambiguityQuestion}`
        : `Captured "${outcome.task?.title}"`,
    );
  }

  async function handleToggleComplete(task: Task) {
    await service!.updateTask(task.id, {
      status: task.status === "completed" ? "ready" : "completed",
    });
    await refresh();
  }

  async function handleStartFocus(task: Task) {
    const session = await service!.startFocusSession(task.id);
    setFocusSessionId(session.id);
    setFocusTaskId(task.id);
    setDetailTaskId(null);
  }

  async function handleFinishFocus(elapsedSeconds: number, markDone: boolean) {
    if (focusSessionId) {
      await service!.finishFocusSession(focusSessionId, elapsedSeconds, markDone);
    }
    setFocusTaskId(null);
    setFocusSessionId(null);
    await refresh();
    showToast(markDone ? "Mission completed and focus time recorded." : "Focus session saved locally.");
  }

  async function handleAutoPlan(dateISO: string) {
    const prop = await service!.proposeSchedule(dateISO);
    setProposal(prop);
  }

  async function handleApplyProposal(target: ScheduleProposal) {
    await service!.applyScheduleProposal(target.id, true);
    setProposal(null);
    await refresh();
    showToast(`Applied Plan Diff for ${target.dateISO}.`);
  }

  async function handleRejectProposal(target: ScheduleProposal) {
    await service!.rejectScheduleProposal(target.id);
    setProposal(null);
    await refresh();
    showToast("Kept current schedule unchanged.");
  }

  async function handleRecover(taskId: string, action: "keep" | "move" | "split" | "drop") {
    await service!.recoverTask(taskId, action);
    setRecoveryTaskId(null);
    await refresh();
    showToast(`Recovery action "${action}" applied.`);
  }

  async function handleExportBackup() {
    const env = await service!.exportBackupEnvelope();
    const blob = new Blob([JSON.stringify(env, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tracker-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    await refresh();
    showToast(`Exported verified backup (${env.checksumSha256.slice(0, 8)}…).`);
  }

  async function handleExportConv(conversationId: string) {
    const data = await service!.exportConversation(conversationId);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tracker-thread-${conversationId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Conversation thread exported.");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <div>
          <div className="brand">
            <TrackerLogo size={24} />
            <span>
              TRACKER<span className="brand-dot">.</span>
            </span>
          </div>

          <nav className="nav-group">
            <button className={`nav-btn ${tab === "now" ? "active" : ""}`} id="nav-now" onClick={() => setTab("now")}>
              <span className="nav-btn-left"><Home size={16} /> Now</span>
            </button>
            <button className={`nav-btn ${tab === "flow" ? "active" : ""}`} id="nav-flow" onClick={() => setTab("flow")}>
              <span className="nav-btn-left"><Calendar size={16} /> Flow</span>
            </button>
            <button className={`nav-btn ${tab === "atlas" ? "active" : ""}`} id="nav-atlas" onClick={() => setTab("atlas")}>
              <span className="nav-btn-left"><Network size={16} /> Atlas</span>
            </button>
            <button className={`nav-btn ${tab === "assistant" ? "active" : ""}`} id="nav-assistant" onClick={() => setTab("assistant")}>
              <span className="nav-btn-left"><Sparkles size={16} /> Assistant</span>
            </button>
          </nav>
        </div>

        <div className="sidebar-footer">
          <button className={`nav-btn ${tab === "vault" ? "active" : ""}`} id="nav-vault" onClick={() => setTab("vault")}>
            <span className="nav-btn-left"><Layers size={15} /> Vault</span>
            <span className="nav-count">
              {snapshot.commitments.filter((c) => c.status !== "fulfilled" && c.status !== "cancelled").length}
            </span>
          </button>
          <button className="nav-btn" id="btn-open-command" onClick={() => setCommandOpen(true)}>
            <span className="nav-btn-left"><Search size={15} /> Search</span>
            <span className="nav-kbd">Ctrl K</span>
          </button>
          <button className="nav-btn" onClick={() => setTab("now")}>
            <span className="nav-btn-left"><Inbox size={15} /> Queue</span>
            <span className="nav-count">{inboxCount}</span>
          </button>
          <button className={`nav-btn ${tab === "settings" ? "active" : ""}`} id="nav-settings" onClick={() => setTab("settings")}>
            <span className="nav-btn-left"><Settings size={15} /> Settings</span>
          </button>
          <button className="privacy-pill" onClick={() => setTab("settings")} id="sidebar-sync-pill">
            <span
              className="privacy-dot"
              style={{
                background:
                  sync.status === "conflict" || sync.status === "revoked" || sync.status === "error"
                    ? "var(--tr-alert)"
                    : sync.status === "synced"
                      ? "var(--tr-accent)"
                      : sync.status === "syncing"
                        ? "var(--tr-ai)"
                        : "var(--tr-text-muted)",
              }}
            />
            <span>
              {sync.status === "synced"
                ? "Synced · Cloud AI Off"
                : sync.status === "syncing"
                  ? "Syncing…"
                  : sync.status === "offline"
                    ? "Offline · Cached locally"
                    : sync.status === "conflict"
                      ? "Sync conflict!"
                      : "Local-first · Cloud AI Off"}
            </span>
          </button>
        </div>
      </aside>

      <main className="main-pane">
        <div className="mobile-topbar">
          <div className="brand" style={{ padding: 0, fontSize: 16 }}>
            <TrackerLogo size={20} />
            <span>
              TRACKER<span className="brand-dot">.</span>
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              className="icon-btn"
              aria-label="Open Vault (Commitments, Goals, Notes)"
              onClick={() => setTab("vault")}
            >
              <Layers size={16} />
            </button>
            <button
              className="icon-btn"
              aria-label="Capture or Search"
              onClick={() => setCommandOpen(true)}
            >
              <Search size={16} />
            </button>
            <button
              className="icon-btn"
              aria-label="Settings and Sync"
              onClick={() => setTab("settings")}
            >
              <Settings size={16} />
            </button>
          </div>
        </div>

        {storageError && (
          <div style={{ marginBottom: 14, padding: 10, borderRadius: "var(--tr-radius-sm)", background: "var(--tr-alert-soft)", border: "1px solid var(--tr-alert)", color: "var(--tr-alert)", fontSize: 12 }}>
            {storageError}
          </div>
        )}

        {tab === "now" && (
          <NowView
            snapshot={snapshot}
            onToggleComplete={(t) => void handleToggleComplete(t)}
            onStartFocus={(t) => void handleStartFocus(t)}
            onInspectTask={(t) => setDetailTaskId(t.id)}
            onQuickAdd={handleQuickAdd}
            onAutoPlan={(d) => void handleAutoPlan(d)}
            onOpenRecovery={(t) => setRecoveryTaskId(t.id)}
            onOpenDayReplay={() => setReplayOpen(true)}
            onOpenCommand={() => setCommandOpen(true)}
            onOpenCommitments={() => {
              setVaultSection("commitments");
              setTab("vault");
            }}
            onLoadSample={async () => {
              await service.loadSampleWorkspace();
              await refresh();
              showToast("Loaded editable sample workspace.");
            }}
            onNavigate={(next) => setTab(next)}
          />
        )}

        {tab === "flow" && (
          <FlowView
            snapshot={snapshot}
            onAutoPlan={(d) => void handleAutoPlan(d)}
            onToggleLock={async (blockId) => {
              await service.toggleTimeBlockLock(blockId);
              await refresh();
            }}
            onRemoveBlock={async (blockId) => {
              await service.deleteTimeBlock(blockId);
              await refresh();
              showToast("Removed time block.");
            }}
            onAddFixedEvent={async (title, dateISO, startHHMM, endHHMM) => {
              const [y, m, d] = dateISO.split("-").map(Number);
              const [sh, sm] = startHHMM.split(":").map(Number);
              const [eh, em] = endHHMM.split(":").map(Number);
              await service.createEvent({
                title,
                startAt: new Date(y!, (m ?? 1) - 1, d!, sh ?? 9, sm ?? 0).toISOString(),
                endAt: new Date(y!, (m ?? 1) - 1, d!, eh ?? 10, em ?? 0).toISOString(),
                isFixed: true,
                isLocked: true,
              });
              await refresh();
              showToast(`Locked fixed event "${title}".`);
            }}
            onQuickScheduleTask={async (task, dateISO) => {
              const [y, m, d] = dateISO.split("-").map(Number);
              const start = new Date(y!, (m ?? 1) - 1, d!, 11, 0);
              const end = new Date(start.getTime() + task.estimatedMinutes * 60 * 1000);
              await service.createManualTimeBlock({
                taskId: task.id,
                eventId: null,
                title: task.title,
                startAt: start.toISOString(),
                endAt: end.toISOString(),
                isLocked: false,
                source: "user",
              });
              await refresh();
              showToast(`Placed "${task.title}" at 11:00.`);
            }}
            onInspectTask={(t) => setDetailTaskId(t.id)}
          />
        )}

        {tab === "atlas" && (
          <AtlasView
            snapshot={snapshot}
            onOpenTaskId={(id) => setDetailTaskId(id)}
          />
        )}

        {tab === "assistant" && (
          <AssistantView
            snapshot={snapshot}
            aiModeLabel={
              aiConfig.kind === "local_deterministic"
                ? "Local Deterministic Mode · Cloud AI Off"
                : aiConfig.kind === "gemini" && snapshot.profile.cloudAiEnabled
                  ? `Gemini · ${aiConfig.model}`
                  : aiConfig.kind === "openai_compatible" && snapshot.profile.cloudAiEnabled
                    ? `BYOK · ${aiConfig.model}`
                    : "Local Deterministic Mode · Cloud AI Off"
            }
            activeConvId={activeConvId}
            onSelectConv={(id) => setActiveConvId(id)}
            onNewConv={async () => {
              const { conversation } = await service.createConversation("New conversation");
              setActiveConvId(conversation.id);
              await refresh();
              return conversation.id;
            }}
            onSend={async (convId, text) => {
              const res = await runAssistantTurn({
                service,
                snapshot,
                conversationId: convId,
                userText: text,
                config: aiConfig,
                apiKey: aiApiKey,
              });
              await refresh();
              if (res.error) showToast(res.error);
            }}
            onExportConv={(id) => void handleExportConv(id)}
            onApplyProposal={(p) => setProposal(p)}
            onCreateMemory={async (content, category) => {
              await service.createMemory({ content, category, confidence: "confirmed" });
              await refresh();
              showToast("Saved confirmed memory item.");
            }}
            onDeleteMemory={async (id) => {
              await service.deleteMemory(id);
              await refresh();
              showToast("Memory deleted from local retrieval.");
            }}
          />
        )}

        {tab === "vault" && (
          <VaultView
            snapshot={snapshot}
            initialSection={vaultSection}
            onCreateCommitment={async (input) => {
              await service.createCommitment(input);
              await refresh();
              showToast(`Tracking commitment: "${input.title}".`);
            }}
            onUpdateCommitmentStatus={async (id, status) => {
              await service.updateCommitmentStatus(id, status);
              await refresh();
              showToast(`Commitment marked ${status}.`);
            }}
            onRenegotiateCommitment={async (id, newDueAt, note) => {
              await service.renegotiateCommitment(id, newDueAt, note);
              await refresh();
              showToast("Commitment renegotiated and reminder updated.");
            }}
            onCreateFollowUp={async (input) => {
              await service.createFollowUp(input);
              await refresh();
              showToast("Follow-up scheduled.");
            }}
            onUpdateFollowUpStatus={async (id, status) => {
              await service.updateFollowUpStatus(id, status);
              await refresh();
            }}
            onCreateGoal={async (input) => {
              await service.createGoal(input);
              await refresh();
              showToast(`Added goal: "${input.title}".`);
            }}
            onUpdateGoalStatus={async (id, status) => {
              await service.updateGoalStatus(id, status);
              await refresh();
              showToast(`Goal marked ${status}.`);
            }}
            onCreateMilestone={async (input) => {
              await service.createMilestone(input);
              await refresh();
            }}
            onToggleMilestone={async (id) => {
              await service.toggleMilestone(id);
              await refresh();
            }}
            onCreateHabit={async (input) => {
              await service.createHabit(input);
              await refresh();
              showToast(`Habit added: "${input.title}".`);
            }}
            onToggleHabitForDate={async (habitId, dateISO) => {
              await service.toggleHabitForDate(habitId, dateISO);
              await refresh();
            }}
            onCreateNote={async (title, content, tags, projectId) => {
              await service.createNote(title, content, tags, projectId ? "project" : null, projectId);
              await refresh();
              showToast("Note saved locally.");
            }}
            onUpdateNote={async (id, patch) => {
              await service.updateNote(id, patch);
              await refresh();
              showToast("Note updated.");
            }}
            onDeleteNote={async (id) => {
              await service.deleteNote(id);
              await refresh();
              showToast("Note removed.");
            }}
            onCreateDecision={async (title, rationale, projectId) => {
              await service.createDecision(title, rationale, projectId);
              await refresh();
              showToast("Decision recorded.");
            }}
          />
        )}

        {tab === "settings" && (
          <SettingsView
            snapshot={snapshot}
            stats={stats}
            pwa={pwa}
            sync={sync}
            notifications={notifications}
            aiConfig={aiConfig}
            aiApiKey={aiApiKey}
            onSaveAiConfig={(next, nextKey) => {
              setAiConfig(next);
              setAiApiKey(nextKey);
              saveAiConfig(next);
              saveAiApiKey(nextKey, next.persistKeyLocally);
              showToast(
                next.kind === "local_deterministic"
                  ? "Switched to Local Deterministic Mode."
                  : `Saved ${next.kind} config on this device only.`,
              );
            }}
            onUpdateProfile={async (patch) => {
              await service.updateProfile(patch);
              await refresh();
              showToast("Settings updated.");
            }}
            onExportBackup={handleExportBackup}
            onRestoreBackup={async (rawJson) => {
              try {
                const res = await service.restoreBackupEnvelope(rawJson);
                await refresh();
                showToast(`Backup restored (${res.taskCount} tasks verified).`);
              } catch (err) {
                showToast(`Restore rejected: ${err instanceof Error ? err.message : "invalid file"}`);
              }
            }}
            onCheckIntegrity={async () => {
              const res = await service.checkIntegrity();
              showToast(res.ok ? `Integrity OK: ${res.details}` : `Issue: ${res.details}`);
            }}
            onLoadSample={async () => {
              await service.loadSampleWorkspace();
              await refresh();
              showToast("Sample workspace loaded.");
            }}
            onClearWorkspace={async () => {
              await service.clearWorkspace();
              setActiveConvId(null);
              await refresh();
              showToast("Workspace cleared.");
            }}
          />
        )}
      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button className={tab === "now" ? "active" : ""} onClick={() => setTab("now")}>
          <Home size={18} />
          Now
        </button>
        <button className={tab === "flow" ? "active" : ""} onClick={() => setTab("flow")}>
          <Calendar size={18} />
          Flow
        </button>
        <button className={tab === "atlas" ? "active" : ""} onClick={() => setTab("atlas")}>
          <Network size={18} />
          Atlas
        </button>
        <button className={tab === "assistant" ? "active" : ""} onClick={() => setTab("assistant")}>
          <Sparkles size={18} />
          Ask
        </button>
      </nav>

      {commandOpen && (
        <UniversalCommandModal
          onClose={() => setCommandOpen(false)}
          onCapture={handleQuickAdd}
          onSearch={(q) => service.search(q)}
          onNavigate={(next) => setTab(next)}
        />
      )}

      {focusTask && (
        <FocusCocoonOverlay
          task={focusTask}
          subtasks={snapshot.tasks.filter((t) => !t.deletedAt && t.parentTaskId === focusTask.id)}
          onToggleSubtask={(s) => void handleToggleComplete(s)}
          onExit={() => {
            setFocusTaskId(null);
            setFocusSessionId(null);
          }}
          onFinish={(sec, done) => void handleFinishFocus(sec, done)}
        />
      )}

      {proposal && (
        <PlanDiffModal
          proposal={proposal}
          onApply={() => void handleApplyProposal(proposal)}
          onReject={() => void handleRejectProposal(proposal)}
        />
      )}

      {replayOpen && dayReplay && (
        <DayReplayModal replay={dayReplay} onClose={() => setReplayOpen(false)} />
      )}

      {recoveryTask && (
        <RecoveryLoopModal
          task={recoveryTask}
          onRecover={(action) => void handleRecover(recoveryTask.id, action)}
          onClose={() => setRecoveryTaskId(null)}
        />
      )}

      {detailTask && (
        <TaskDetailModal
          task={detailTask}
          snapshot={snapshot}
          onClose={() => setDetailTaskId(null)}
          onOverridePriority={async (lvl: PriorityLevel | null) => {
            await service.updateTask(detailTask.id, { priorityOverride: lvl });
            await refresh();
          }}
          onUpdateRecurrence={async (recurrence) => {
            await service.updateTask(detailTask.id, { recurrence });
            await refresh();
            showToast(recurrence === "none" ? "Repeat disabled." : `Repeats ${recurrence}.`);
          }}
          onStartFocus={() => void handleStartFocus(detailTask)}
          onOpenRecovery={() => {
            setDetailTaskId(null);
            setRecoveryTaskId(detailTask.id);
          }}
          onToggleComplete={() => void handleToggleComplete(detailTask)}
        />
      )}

      {sync.conflict && (
        <SyncConflictModal
          localTasksCount={sync.conflict.localSnapshot.tasks.filter((t) => !t.deletedAt).length}
          remoteTasksCount={sync.conflict.remoteRecord.payload.tasks.filter((t) => !t.deletedAt).length}
          remoteRevision={sync.conflict.remoteRecord.revision}
          remoteUpdatedAt={sync.conflict.remoteRecord.updatedAt}
          onKeepLocal={() => void sync.resolveKeepLocal()}
          onUseRemote={() => void sync.resolveUseRemote()}
          onExportBackup={() => void handleExportBackup()}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
