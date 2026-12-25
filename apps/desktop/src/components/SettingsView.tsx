import React, { useRef, useState } from "react";
import { Bell, Cloud, CloudOff, Download, RefreshCw, Shield, Smartphone, Upload } from "lucide-react";
import type { StorageStats, TrackerSnapshotData } from "@tracker/domain";
import type { AiProviderConfig, AiProviderKind } from "../lib/aiProvider";
import type { BrowserNotificationsController } from "../lib/useNotifications";
import type { PwaState } from "../lib/usePwa";
import type { SyncController } from "../lib/useSync";

interface SettingsViewProps {
  snapshot: TrackerSnapshotData;
  stats: StorageStats | null;
  pwa: PwaState;
  sync: SyncController;
  notifications: BrowserNotificationsController;
  aiConfig: AiProviderConfig;
  aiApiKey: string;
  onSaveAiConfig: (next: AiProviderConfig, nextKey: string) => void;
  onUpdateProfile: (patch: Record<string, unknown>) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onRestoreBackup: (rawJson: string) => Promise<void>;
  onCheckIntegrity: () => Promise<void>;
  onLoadSample: () => Promise<void>;
  onClearWorkspace: () => Promise<void>;
}

const SYNC_STATUS_LABEL: Record<SyncController["status"], string> = {
  local_only: "Local only",
  offline: "Offline (cached locally)",
  idle: "Ready to sync",
  syncing: "Syncing…",
  synced: "Synced",
  conflict: "Conflict — action needed",
  revoked: "Device revoked",
  error: "Sync error",
};

function minToTime(totalMinutes: number): string {
  const h = String(Math.floor(totalMinutes / 60) % 24).padStart(2, "0");
  const m = String(totalMinutes % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function timeToMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return Math.max(0, Math.min(1439, (h ?? 0) * 60 + (m ?? 0)));
}

export function SettingsView({
  snapshot,
  stats,
  pwa,
  sync,
  notifications,
  aiConfig,
  aiApiKey,
  onSaveAiConfig,
  onUpdateProfile,
  onExportBackup,
  onRestoreBackup,
  onCheckIntegrity,
  onLoadSample,
  onClearWorkspace,
}: SettingsViewProps) {
  const { profile } = snapshot;
  const [name, setName] = useState(profile.displayName);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [draftAi, setDraftAi] = useState<AiProviderConfig>(aiConfig);
  const [draftKey, setDraftKey] = useState(aiApiKey);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function handleAuth(mode: "signin" | "signup" | "magic") {
    if (!email.trim()) {
      setAuthMsg("Enter your email first.");
      return;
    }
    setAuthBusy(true);
    setAuthMsg(null);
    try {
      if (mode === "magic") {
        setAuthMsg(await sync.sendMagicLink(email.trim()));
      } else if (mode === "signup") {
        setAuthMsg(await sync.signUpWithPassword(email.trim(), password));
      } else {
        await sync.signInWithPassword(email.trim(), password);
        setPassword("");
      }
    } catch (err) {
      setAuthMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setAuthBusy(false);
    }
  }

  return (
    <div className="page-wrap">
      <header className="space-header">
        <div>
          <h1 className="space-title">Settings &amp; Data</h1>
          <p className="space-sub">Cross-device sync, BYOK AI, browser notifications, PWA install, and backups.</p>
        </div>
      </header>

      <section className="surface-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="card-head" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {sync.userEmail ? <Cloud size={18} color="var(--tr-accent)" /> : <CloudOff size={18} color="var(--tr-text-muted)" />}
              Cross-Device Sync (Supabase)
            </h2>
            <p className="card-subtitle">
              Status: {SYNC_STATUS_LABEL[sync.status]}
              {sync.meta.lastSyncedAt ? ` · Last synced ${sync.meta.lastSyncedAt.slice(11, 19)} UTC · rev ${sync.meta.lastSyncedRevision}` : ""}
            </p>
          </div>
          {sync.userEmail && (
            <button
              className="btn btn-primary btn-sm"
              disabled={sync.status === "syncing" || !pwa.isOnline}
              onClick={() => void sync.syncNow()}
            >
              <RefreshCw size={13} /> Sync Now
            </button>
          )}
        </div>

        {!sync.configured ? (
          <div style={{ padding: 12, borderRadius: "var(--tr-radius-sm)", border: "1px solid var(--tr-border-strong)", background: "var(--tr-bg-elevated)", fontSize: 12.5, lineHeight: 1.55 }}>
            <strong>Supabase environment variables not detected yet.</strong> Tracker continues working locally in IndexedDB. To enable cross-device sync on Vercel:
            <ol style={{ margin: "8px 0 0", paddingLeft: 18 }}>
              <li>Run <code>supabase/migrations/001_tracker_sync.sql</code> in your Supabase SQL Editor.</li>
              <li>Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in Vercel → Project Settings → Environment Variables.</li>
              <li>Redeploy and sign in here on each device.</li>
            </ol>
          </div>
        ) : sync.userEmail ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, padding: 12, borderRadius: "var(--tr-radius-sm)", background: "var(--tr-bg-elevated)", border: "1px solid var(--tr-border)" }}>
              <div style={{ fontSize: 13 }}>
                Signed in as <strong>{sync.userEmail}</strong>
                <div className="mono-meta" style={{ marginTop: 2 }}>This device: {sync.meta.deviceName} ({sync.meta.deviceId.slice(0, 10)})</div>
              </div>
              <button className="btn btn-sm" onClick={() => void sync.signOut()}>
                Sign out (keep local data)
              </button>
            </div>
            {sync.lastMessage && <div className="mono-meta" style={{ whiteSpace: "normal", lineHeight: 1.45 }}>{sync.lastMessage}</div>}
            {sync.devices.length > 0 && (
              <div>
                <div className="mono-meta" style={{ marginBottom: 6 }}>Connected Devices ({sync.devices.length})</div>
                <div className="task-list">
                  {sync.devices.map((d) => (
                    <div key={d.deviceId} className="task-row" style={{ border: "1px solid var(--tr-border)" }}>
                      <span className="task-row-title">
                        {d.deviceName} {d.deviceId === sync.meta.deviceId ? "(this device)" : ""}
                      </span>
                      <span className="mono-meta">{d.lastSeenAt.slice(0, 10)}</span>
                      {d.revokedAt ? (
                        <span className="tag alert">Revoked</span>
                      ) : (
                        <button className="btn btn-sm btn-alert" onClick={() => void sync.revokeDevice(d.deviceId)}>
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <p className="space-sub" style={{ margin: 0 }}>
              Optional: sign in to sync your IndexedDB workspace across your phone, tablet, and laptop.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
              <input className="input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input className="input" type="password" placeholder="Password (optional for Magic Link)" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="btn btn-primary btn-sm" disabled={authBusy} onClick={() => void handleAuth("signin")}>
                Sign In
              </button>
              <button className="btn btn-sm" disabled={authBusy} onClick={() => void handleAuth("signup")}>
                Create Account
              </button>
              <button className="btn btn-sm" disabled={authBusy} onClick={() => void handleAuth("magic")}>
                Send Magic Link
              </button>
            </div>
            {authMsg && <div style={{ fontSize: 12.5, color: "var(--tr-accent)" }}>{authMsg}</div>}
          </div>
        )}
      </section>

      <div className="settings-grid">
        <section className="surface-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 className="card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Shield size={18} color="var(--tr-ai)" /> AI Provider (BYOK &amp; Privacy)
          </h2>

          <div className="field">
            <label htmlFor="ai-provider-kind">Assistant Provider</label>
            <select
              id="ai-provider-kind"
              className="select"
              value={draftAi.kind}
              onChange={(e) => {
                const kind = e.target.value as AiProviderKind;
                setDraftAi((prev) => ({
                  ...prev,
                  kind,
                  model:
                    kind === "gemini"
                      ? "gemini-2.5-flash"
                      : kind === "openai_compatible"
                        ? "gpt-4o-mini"
                        : prev.model,
                }));
              }}
            >
              <option value="local_deterministic">Local Deterministic Mode (Off — zero network)</option>
              <option value="gemini">Google Gemini API (BYOK)</option>
              <option value="openai_compatible">OpenAI-Compatible / Local Ollama (BYOK)</option>
            </select>
          </div>

          <label style={{ fontSize: 13 }}>
            <input
              type="checkbox"
              id="cloud-ai-toggle"
              checked={profile.cloudAiEnabled}
              onChange={(e) => void onUpdateProfile({ cloudAiEnabled: e.target.checked })}
              style={{ marginRight: 8 }}
            />
            Allow Cloud AI processing (sends minimal task/commitment context only)
          </label>

          {draftAi.kind !== "local_deterministic" && (
            <>
              <div className="field">
                <label htmlFor="ai-model-input">Model name</label>
                <input
                  id="ai-model-input"
                  className="input"
                  value={draftAi.model}
                  onChange={(e) => setDraftAi((prev) => ({ ...prev, model: e.target.value }))}
                  placeholder="gemini-2.5-flash"
                />
              </div>

              {draftAi.kind === "openai_compatible" && (
                <div className="field">
                  <label htmlFor="ai-base-url">Base URL (supports localhost Ollama)</label>
                  <input
                    id="ai-base-url"
                    className="input"
                    value={draftAi.baseUrl}
                    onChange={(e) => setDraftAi((prev) => ({ ...prev, baseUrl: e.target.value }))}
                    placeholder="https://api.openai.com/v1 or http://localhost:11434/v1"
                  />
                </div>
              )}

              <div className="field">
                <label htmlFor="ai-api-key">API Key (never synced or exported in backups)</label>
                <input
                  id="ai-api-key"
                  type="password"
                  className="input"
                  autoComplete="off"
                  value={draftKey}
                  onChange={(e) => setDraftKey(e.target.value)}
                  placeholder="Paste key (stored only on this device)"
                />
              </div>

              <label style={{ fontSize: 12.5, color: "var(--tr-text-secondary)" }}>
                <input
                  type="checkbox"
                  checked={draftAi.persistKeyLocally}
                  onChange={(e) => setDraftAi((prev) => ({ ...prev, persistKeyLocally: e.target.checked }))}
                  style={{ marginRight: 8 }}
                />
                Remember key in this browser (otherwise cleared when tab closes)
              </label>
            </>
          )}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              className="btn btn-primary btn-sm"
              id="btn-save-ai"
              onClick={() => onSaveAiConfig(draftAi, draftKey)}
            >
              Save AI Settings
            </button>
            {draftKey && (
              <button
                className="btn btn-sm btn-alert"
                onClick={() => {
                  setDraftKey("");
                  onSaveAiConfig({ ...draftAi, kind: "local_deterministic" }, "");
                }}
              >
                Clear Key
              </button>
            )}
          </div>
          <div className="mono-meta" style={{ fontSize: 11, whiteSpace: "normal", lineHeight: 1.45 }}>
            All AI tool calls are schema-validated locally; keys are excluded from backups, sync, and logs.
          </div>
        </section>

        <section className="surface-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 className="card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Bell size={18} color="var(--tr-accent)" /> Browser Notifications &amp; Quiet Hours
          </h2>

          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span className={`tag ${notifications.permission === "granted" ? "lime" : notifications.permission === "denied" ? "alert" : ""}`}>
              Permission: {notifications.permission}
            </span>
            {notifications.inQuietHours && <span className="tag ai">Quiet hours active</span>}
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              className="btn btn-primary btn-sm"
              id="btn-allow-notifications"
              disabled={notifications.permission === "unsupported"}
              onClick={() => void notifications.requestPermission()}
            >
              {notifications.permission === "granted" ? "Notifications Enabled" : "Allow Notifications"}
            </button>
            <button
              className="btn btn-sm"
              disabled={notifications.permission === "unsupported"}
              onClick={() => void notifications.sendTestNotification()}
            >
              Send Test Alert
            </button>
          </div>

          <label style={{ fontSize: 13 }}>
            <input
              type="checkbox"
              checked={profile.quietHours.enabled}
              onChange={(e) =>
                void onUpdateProfile({
                  quietHours: { ...profile.quietHours, enabled: e.target.checked },
                })
              }
              style={{ marginRight: 8 }}
            />
            Enable quiet hours
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            <div className="field">
              <label htmlFor="quiet-start">Quiet from</label>
              <input
                id="quiet-start"
                type="time"
                className="input"
                value={minToTime(profile.quietHours.startMinute)}
                onChange={(e) =>
                  void onUpdateProfile({
                    quietHours: { ...profile.quietHours, startMinute: timeToMin(e.target.value) },
                  })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="quiet-end">Quiet until</label>
              <input
                id="quiet-end"
                type="time"
                className="input"
                value={minToTime(profile.quietHours.endMinute)}
                onChange={(e) =>
                  void onUpdateProfile({
                    quietHours: { ...profile.quietHours, endMinute: timeToMin(e.target.value) },
                  })
                }
              />
            </div>
          </div>

          <div className="mono-meta" style={{ fontSize: 11, whiteSpace: "normal", lineHeight: 1.45 }}>
            Reminders fire while Tracker is open or running in a background tab. Closed browser tabs cannot push OS alarms without a push server.
          </div>
        </section>
      </div>

      <div className="settings-grid">
        <section className="surface-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 className="card-title">Profile &amp; Appearance</h2>
          <div className="field">
            <label htmlFor="profile-name">Display name</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input id="profile-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
              <button className="btn btn-sm" onClick={() => void onUpdateProfile({ displayName: name })}>Save</button>
            </div>
          </div>
          <div className="field">
            <label>Theme (Obsidian dark / Bone light)</label>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                className={`btn btn-sm ${profile.theme === "obsidian" ? "btn-primary" : ""}`}
                id="btn-theme-obsidian"
                onClick={() => void onUpdateProfile({ theme: "obsidian" })}
              >
                Obsidian Dark
              </button>
              <button
                className={`btn btn-sm ${profile.theme === "bone" ? "btn-primary" : ""}`}
                id="btn-theme-bone"
                onClick={() => void onUpdateProfile({ theme: "bone" })}
              >
                Bone Light
              </button>
            </div>
          </div>
          <div className="field">
            <label>
              <input
                type="checkbox"
                checked={profile.reducedMotion}
                onChange={(e) => void onUpdateProfile({ reducedMotion: e.target.checked })}
                style={{ marginRight: 8 }}
              />
              Reduced motion mode
            </label>
          </div>
          <div className="field">
            <label htmlFor="retention-limit">Conversation thread retention cap (1–500)</label>
            <input
              id="retention-limit"
              type="number"
              min={1}
              max={500}
              className="input"
              value={profile.conversationRetentionLimit}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v >= 1 && v <= 500) void onUpdateProfile({ conversationRetentionLimit: v });
              }}
            />
          </div>
        </section>

        <section className="surface-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 className="card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Smartphone size={18} /> Install App (PWA) &amp; Boundaries
          </h2>
          {pwa.isStandalone ? (
            <span className="tag lime" style={{ width: "fit-content" }}>Installed as standalone app</span>
          ) : pwa.canInstall ? (
            <button className="btn btn-primary btn-sm" onClick={() => void pwa.promptInstall()}>
              Install Tracker on this device
            </button>
          ) : pwa.isIosSafari ? (
            <div style={{ fontSize: 12.5, color: "var(--tr-text-secondary)", lineHeight: 1.45 }}>
              On iPhone/iPad Safari, tap <strong>Share → Add to Home Screen</strong> to install Tracker with offline caching.
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: "var(--tr-text-secondary)" }}>
              Offline app-shell caching is active on production builds. Use your browser menu to install Tracker.
            </div>
          )}

          <div style={{ padding: 10, borderRadius: "var(--tr-radius-sm)", border: "1px solid var(--tr-border)", fontSize: 12 }}>
            Network status: <strong>{pwa.isOnline ? "Online" : "Offline"}</strong> · ADX OS Integration: <strong>Disabled</strong>
          </div>

          <div style={{ padding: 10, borderRadius: "var(--tr-radius-sm)", border: "1px solid var(--tr-border)", fontSize: 12 }}>
            Working hours: <strong>{minToTime(profile.workingHours.startMinute)}–{minToTime(profile.workingHours.endMinute)}</strong> · Buffer: <strong>{profile.bufferMinutes}m</strong>
          </div>
        </section>
      </div>

      <section className="surface-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="card-head" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">Local Storage, Backup &amp; Restore</h2>
            <p className="card-subtitle">
              Adapter: {stats?.adapter ?? "loading"} · Used: {stats ? `${(stats.estimatedBytes / 1024).toFixed(1)} KB` : "—"} · Tasks: {stats?.recordCounts.tasks ?? 0}
            </p>
          </div>
          <button className="btn btn-sm" onClick={() => void onCheckIntegrity()}>
            Run Integrity Check
          </button>
        </div>

        {stats?.warnings && stats.warnings.length > 0 && (
          <div style={{ padding: 10, borderRadius: "var(--tr-radius-sm)", border: "1px solid var(--tr-alert)", background: "var(--tr-alert-soft)", fontSize: 12 }}>
            {stats.warnings.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn btn-primary btn-sm" onClick={() => void onExportBackup()} id="btn-export-backup">
            <Download size={14} /> Export Backup JSON (SHA-256)
          </button>
          <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
            <Upload size={14} /> Restore from Backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            style={{ display: "none" }}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const txt = await file.text();
              await onRestoreBackup(txt);
              e.target.value = "";
            }}
          />
          <button className="btn btn-sm" onClick={() => void onLoadSample()}>
            Load Sample Workspace
          </button>
          <button className="btn btn-alert btn-sm" onClick={() => void onClearWorkspace()}>
            Clear Workspace
          </button>
        </div>
      </section>

      <section className="surface-card">
        <h2 className="card-title" style={{ marginBottom: 10 }}>Recent Audit Log</h2>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid var(--tr-border-strong)", color: "var(--tr-text-muted)" }}>
                <th style={{ padding: 6 }}>Time</th>
                <th style={{ padding: 6 }}>Actor</th>
                <th style={{ padding: 6 }}>Action</th>
                <th style={{ padding: 6 }}>Entity</th>
                <th style={{ padding: 6 }}>Approval</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.auditEvents.slice(0, 12).map((ae) => (
                <tr key={ae.id} style={{ borderBottom: "1px solid var(--tr-border)" }}>
                  <td style={{ padding: 6 }} className="mono-meta">{ae.timestamp.slice(11, 19)}</td>
                  <td style={{ padding: 6 }}>{ae.actor}</td>
                  <td style={{ padding: 6 }} className="mono-meta">{ae.action}</td>
                  <td style={{ padding: 6 }}>{ae.entityType}</td>
                  <td style={{ padding: 6 }}><span className={`tag ${ae.approvalStatus === "blocked" ? "alert" : ""}`}>{ae.approvalStatus}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
