import React, { useRef, useState } from "react";
import { Download, Shield, Upload } from "lucide-react";
import type { StorageStats, TrackerSnapshotData } from "@tracker/domain";

interface SettingsViewProps {
  snapshot: TrackerSnapshotData;
  stats: StorageStats | null;
  onUpdateProfile: (patch: Record<string, unknown>) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onRestoreBackup: (rawJson: string) => Promise<void>;
  onCheckIntegrity: () => Promise<void>;
  onLoadSample: () => Promise<void>;
  onClearWorkspace: () => Promise<void>;
}

export function SettingsView({
  snapshot,
  stats,
  onUpdateProfile,
  onExportBackup,
  onRestoreBackup,
  onCheckIntegrity,
  onLoadSample,
  onClearWorkspace,
}: SettingsViewProps) {
  const { profile } = snapshot;
  const [name, setName] = useState(profile.displayName);
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="page-wrap">
      <header className="space-header">
        <div>
          <h1 className="space-title">Settings &amp; Data</h1>
          <p className="space-sub">Local ownership, privacy guardrails, appearance, and portable backups.</p>
        </div>
      </header>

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
          <h2 className="card-title">Privacy &amp; AI Boundary</h2>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: 12, borderRadius: "var(--tr-radius-sm)", background: "var(--tr-ai-soft)", border: "1px solid var(--tr-ai)" }}>
            <Shield size={18} color="var(--tr-ai)" style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>
              <strong>Active Mode:</strong> Local Deterministic Mode. No cloud AI provider is called by default, and no personal data leaves your device.
            </div>
          </div>
          <label style={{ fontSize: 13 }}>
            <input
              type="checkbox"
              checked={profile.cloudAiEnabled}
              onChange={(e) => void onUpdateProfile({ cloudAiEnabled: e.target.checked })}
              style={{ marginRight: 8 }}
            />
            Allow future BYOK cloud AI adapters (Phase 3 — disabled by default)
          </label>
          <div style={{ padding: 12, borderRadius: "var(--tr-radius-sm)", border: "1px solid var(--tr-border)", fontSize: 12.5 }}>
            <strong>ADX OS Integration:</strong> Disabled (zero shared database coupling). Versioned contracts live in <code>@tracker/contracts</code>.
          </div>
          <div style={{ padding: 12, borderRadius: "var(--tr-radius-sm)", border: "1px solid var(--tr-border)", fontSize: 12.5 }}>
            <strong>Optional Encrypted Sync:</strong> Disabled by default (Phase 6 roadmap).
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
