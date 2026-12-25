import React, { useState } from "react";
import { Download, Plus, Send, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import type { ScheduleProposal, TrackerSnapshotData } from "@tracker/domain";

interface AssistantViewProps {
  snapshot: TrackerSnapshotData;
  aiModeLabel: string;
  activeConvId: string | null;
  onSelectConv: (id: string) => void;
  onNewConv: () => Promise<string>;
  onSend: (conversationId: string, text: string) => Promise<void>;
  onExportConv: (conversationId: string) => void;
  onApplyProposal: (proposal: ScheduleProposal) => void;
  onCreateMemory: (content: string, category: string) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
}

const PROMPTS = [
  "Plan my tomorrow",
  "What should I work on now?",
  "Review this week",
  "What am I waiting on?",
];

export function AssistantView({
  snapshot,
  aiModeLabel,
  activeConvId,
  onSelectConv,
  onNewConv,
  onSend,
  onExportConv,
  onApplyProposal,
  onCreateMemory,
  onDeleteMemory,
}: AssistantViewProps) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [memText, setMemText] = useState("");
  const [memCat, setMemCat] = useState("Preference");

  const conversations = [...snapshot.conversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const currentConv = conversations.find((c) => c.id === activeConvId) ?? conversations[0] ?? null;
  const messages = currentConv
    ? snapshot.messages
        .filter((m) => m.conversationId === currentConv.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    : [];
  const memories = snapshot.memories.filter((m) => !m.deletedAt);

  async function handleSubmit(textToSend: string) {
    if (!textToSend.trim() || sending) return;
    setSending(true);
    try {
      const convId = currentConv?.id ?? (await onNewConv());
      setInput("");
      await onSend(convId, textToSend.trim());
    } finally {
      setSending(false);
    }
  }

  async function handleAddMemory(e: React.FormEvent) {
    e.preventDefault();
    if (!memText.trim()) return;
    await onCreateMemory(memText.trim(), memCat);
    setMemText("");
  }

  return (
    <div className="page-wrap">
      <header className="space-header">
        <div>
          <h1 className="space-title">Assistant</h1>
          <p className="space-sub">One personalised interface backed by validated local tools.</p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className="tag ai" id="ai-mode-badge">
            <ShieldCheck size={12} /> {aiModeLabel}
          </span>
          <span className="mono-meta">
            {conversations.length} / {snapshot.profile.conversationRetentionLimit} threads
          </span>
        </div>
      </header>

      <div className="assistant-shell">
        <aside className="assistant-pane" aria-label="Conversation threads">
          <div style={{ padding: 12, borderBottom: "1px solid var(--tr-border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: 12.5 }}>Threads</strong>
            <button className="btn btn-sm" onClick={() => void onNewConv()} id="btn-new-thread">
              <Plus size={13} /> New
            </button>
          </div>
          <div style={{ padding: 8, display: "flex", flexDirection: "column", gap: 4, overflowY: "auto", flex: 1 }}>
            {conversations.length === 0 ? (
              <div style={{ padding: 10, fontSize: 12, color: "var(--tr-text-muted)" }}>
                No threads yet. Retention cap keeps the {snapshot.profile.conversationRetentionLimit} most recent threads locally.
              </div>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  className={`nav-btn ${currentConv?.id === c.id ? "active" : ""}`}
                  style={{ padding: "8px 10px", fontSize: 12.5 }}
                  onClick={() => onSelectConv(c.id)}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.title}</span>
                </button>
              ))
            )}
          </div>
          {currentConv && (
            <div style={{ padding: 10, borderTop: "1px solid var(--tr-border)" }}>
              <button className="btn btn-sm" style={{ width: "100%" }} onClick={() => onExportConv(currentConv.id)}>
                <Download size={13} /> Export Thread
              </button>
            </div>
          )}
        </aside>

        <section className="assistant-pane" aria-label="Assistant conversation">
          <div className="chat-messages">
            {messages.length === 0 ? (
              <div style={{ margin: "auto", display: "flex", flexDirection: "column", alignItems: "center", gap: 18, textAlign: "center", padding: "24px 0" }}>
                <div
                  aria-hidden="true"
                  style={{
                    width: 84,
                    height: 84,
                    borderRadius: "50%",
                    border: "1.5px solid var(--tr-ai)",
                    display: "grid",
                    placeItems: "center",
                    background: "var(--tr-ai-soft)",
                  }}
                >
                  <Sparkles size={28} color="var(--tr-ai)" />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontFamily: "var(--tr-font-display)", fontSize: 22 }}>How can I help today?</h2>
                  <p className="space-sub">Runs strictly offline over your local records via validated tools.</p>
                </div>
                <div className="chip-grid">
                  {PROMPTS.map((prompt) => (
                    <button key={prompt} className="prompt-chip" onClick={() => void handleSubmit(prompt)}>
                      <Sparkles size={14} color="var(--tr-ai)" />
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const payload = m.structuredPayload as { kind?: string; proposal?: ScheduleProposal } | null;
                return (
                  <div key={m.id} className={`chat-bubble ${m.role}`}>
                    <div>{m.content}</div>
                    {payload?.kind === "plan_diff" && payload.proposal && (
                      <div style={{ marginTop: 10, padding: 10, borderRadius: "var(--tr-radius-sm)", border: "1px solid var(--tr-ai)", background: "var(--tr-surface)" }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--tr-ai)", marginBottom: 6 }}>
                          Plan Diff Proposal · {payload.proposal.dateISO}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--tr-text-secondary)", marginBottom: 8 }}>
                          {payload.proposal.diff.length} change(s) calculated around fixed events.
                        </div>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => onApplyProposal(payload.proposal!)}
                        >
                          Review Plan Diff
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <form
            className="chat-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmit(input);
            }}
          >
            <input
              className="input"
              id="assistant-input"
              placeholder='Ask anything or say "add task Prepare brief 30m tomorrow"...'
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={sending} id="assistant-send" aria-label="Send message">
              <Send size={15} />
            </button>
          </form>
        </section>

        <aside className="assistant-pane" aria-label="Persistent memory">
          <div style={{ padding: 12, borderBottom: "1px solid var(--tr-border)" }}>
            <strong style={{ fontSize: 12.5 }}>Persistent Memory</strong>
            <div className="card-subtitle">Separate from 100-thread chat retention</div>
          </div>
          <div style={{ padding: 10, display: "flex", flexDirection: "column", gap: 8, overflowY: "auto", flex: 1 }}>
            {memories.length === 0 ? (
              <div style={{ fontSize: 12, color: "var(--tr-text-muted)" }}>No memory items saved yet.</div>
            ) : (
              memories.map((mem) => (
                <div key={mem.id} style={{ padding: 10, border: "1px solid var(--tr-border)", borderRadius: "var(--tr-radius-sm)", background: "var(--tr-bg-elevated)", fontSize: 12.5 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                    <span className="tag">{mem.category} · {mem.confidence}</span>
                    <button
                      aria-label="Delete memory"
                      style={{ background: "none", border: "none", cursor: "pointer", color: "var(--tr-text-muted)" }}
                      onClick={() => void onDeleteMemory(mem.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div>{mem.content}</div>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleAddMemory} style={{ padding: 10, borderTop: "1px solid var(--tr-border)", display: "flex", flexDirection: "column", gap: 6 }}>
            <input className="input" placeholder="Save a confirmed preference..." value={memText} onChange={(e) => setMemText(e.target.value)} />
            <div style={{ display: "flex", gap: 6 }}>
              <input className="input" style={{ flex: 1 }} value={memCat} onChange={(e) => setMemCat(e.target.value)} />
              <button type="submit" className="btn btn-sm">Save</button>
            </div>
          </form>
        </aside>
      </div>
    </div>
  );
}
