import React, { useMemo, useState } from "react";
import { List, Maximize2, Network, ZoomIn, ZoomOut } from "lucide-react";
import type { EntityType, TrackerSnapshotData } from "@tracker/domain";

interface AtlasNode {
  id: string;
  label: string;
  sublabel: string;
  type: EntityType | "me";
  x: number;
  y: number;
  color: string;
  count?: number;
}

interface AtlasEdge {
  id: string;
  from: string;
  to: string;
  relation: string;
}

interface AtlasViewProps {
  snapshot: TrackerSnapshotData;
  onOpenTaskId: (taskId: string) => void;
}

export function AtlasView({ snapshot, onOpenTaskId }: AtlasViewProps) {
  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [zoom, setZoom] = useState(1);
  const [selectedId, setSelectedId] = useState<string>("me");

  const { nodes, edges } = useMemo(() => {
    const cx = 340;
    const cy = 260;
    const list: AtlasNode[] = [
      {
        id: "me",
        label: "Me",
        sublabel: snapshot.profile.displayName,
        type: "me",
        x: cx,
        y: cy,
        color: "var(--tr-accent)",
      },
    ];
    const edgeList: AtlasEdge[] = [];

    const projects = snapshot.projects.filter((p) => !p.deletedAt);
    const ringNodes = [
      ...snapshot.goals.map((g) => ({
        id: g.id,
        label: g.category || "Goals",
        sublabel: g.title,
        type: "goal" as const,
        color: "var(--tr-ai)",
        count: projects.filter((p) => p.goalId === g.id).length,
      })),
      ...projects.map((p) => ({
        id: p.id,
        label: p.category,
        sublabel: p.name,
        type: "project" as const,
        color:
          p.colorToken === "lime"
            ? "var(--tr-accent)"
            : p.colorToken === "ultraviolet"
              ? "var(--tr-ai)"
              : p.colorToken === "coral"
                ? "var(--tr-alert)"
                : "var(--tr-text)",
        count: snapshot.tasks.filter((t) => !t.deletedAt && t.projectId === p.id).length,
      })),
    ];

    const uniqueRing = ringNodes.slice(0, 8);
    uniqueRing.forEach((rn, idx) => {
      const angle = (idx / Math.max(1, uniqueRing.length)) * Math.PI * 2 - Math.PI / 2;
      const radius = 155;
      list.push({
        ...rn,
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
      });
      edgeList.push({
        id: `edge_me_${rn.id}`,
        from: "me",
        to: rn.id,
        relation: rn.type === "goal" ? "aims_for" : "manages",
      });
    });

    const nodeIds = new Set(list.map((n) => n.id));
    for (const rel of snapshot.relationships) {
      if (nodeIds.has(rel.sourceId) && nodeIds.has(rel.targetId)) {
        edgeList.push({
          id: rel.id,
          from: rel.sourceId,
          to: rel.targetId,
          relation: rel.relation,
        });
      }
    }

    // Add open commitments orbiting outer ring
    snapshot.commitments.slice(0, 4).forEach((com, idx) => {
      const angle = idx * 1.4 + 0.4;
      list.push({
        id: com.id,
        label: com.counterparty,
        sublabel: com.title,
        type: "commitment",
        x: cx + Math.cos(angle) * 230,
        y: cy + Math.sin(angle) * 210,
        color: "var(--tr-alert)",
      });
      if (com.projectId && nodeIds.has(com.projectId)) {
        edgeList.push({
          id: `edge_com_${com.id}`,
          from: com.id,
          to: com.projectId,
          relation: "committed_to",
        });
      } else {
        edgeList.push({
          id: `edge_com_${com.id}`,
          from: "me",
          to: com.id,
          relation: "committed_to",
        });
      }
    });

    return { nodes: list, edges: edgeList };
  }, [snapshot]);

  const filteredNodes = nodes.filter((n) => {
    if (n.type === "me") return true;
    if (filter !== "all" && n.type !== filter) return false;
    if (search.trim() && !`${n.label} ${n.sublabel}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });
  const visibleIds = new Set(filteredNodes.map((n) => n.id));
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const selected = nodeMap.get(selectedId) ?? nodes[0]!;
  const relatedEdges = edges.filter((e) => e.from === selected.id || e.to === selected.id);

  const linkedTasks =
    selected.type === "project"
      ? snapshot.tasks.filter((t) => !t.deletedAt && t.projectId === selected.id)
      : selected.type === "goal"
        ? snapshot.tasks.filter((t) => !t.deletedAt && t.goalId === selected.id)
        : [];

  return (
    <div className="page-wrap">
      <header className="space-header">
        <div>
          <h1 className="space-title">Atlas</h1>
          <p className="space-sub">Your world, connected. Derived directly from your local relational database.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <input
            className="input"
            style={{ width: 200 }}
            placeholder="Filter nodes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            className={`btn btn-sm ${viewMode === "map" ? "btn-primary" : ""}`}
            onClick={() => setViewMode("map")}
          >
            <Network size={14} /> Map
          </button>
          <button
            className={`btn btn-sm ${viewMode === "list" ? "btn-primary" : ""}`}
            id="btn-atlas-list"
            onClick={() => setViewMode("list")}
          >
            <List size={14} /> List View
          </button>
        </div>
      </header>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {["all", "goal", "project", "commitment"].map((f) => (
          <button
            key={f}
            className={`btn btn-sm ${filter === f ? "btn-primary" : ""}`}
            onClick={() => setFilter(f)}
          >
            {f === "all" ? "All entities" : f[0]!.toUpperCase() + f.slice(1) + "s"}
          </button>
        ))}
      </div>

      {viewMode === "map" ? (
        <div className="atlas-grid">
          <div className="atlas-canvas">
            <div className="atlas-toolbar">
              <button className="icon-btn" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))}>
                <ZoomIn size={15} />
              </button>
              <button className="icon-btn" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))}>
                <ZoomOut size={15} />
              </button>
              <button className="icon-btn" aria-label="Reset zoom" onClick={() => setZoom(1)}>
                <Maximize2 size={15} />
              </button>
            </div>
            <svg viewBox="0 0 680 520" style={{ width: "100%", height: "100%" }} role="img" aria-label="Atlas personal relationship graph">
              <g transform={`translate(340 260) scale(${zoom}) translate(-340 -260)`}>
                {edges
                  .filter((e) => visibleIds.has(e.from) && visibleIds.has(e.to))
                  .map((edge) => {
                    const a = nodeMap.get(edge.from);
                    const b = nodeMap.get(edge.to);
                    if (!a || !b) return null;
                    const highlight = edge.from === selected.id || edge.to === selected.id;
                    return (
                      <line
                        key={edge.id}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke={highlight ? "var(--tr-accent)" : "var(--tr-border-strong)"}
                        strokeWidth={highlight ? 1.8 : 1}
                        opacity={highlight ? 0.9 : 0.45}
                      />
                    );
                  })}

                {filteredNodes.map((node) => {
                  const isMe = node.type === "me";
                  const isCom = node.type === "commitment";
                  const r = isMe ? 36 : isCom ? 22 : 34;
                  const active = node.id === selected.id;
                  const shortLabel = isCom
                    ? node.label.split(/\s+/)[0]!.slice(0, 10)
                    : node.label.slice(0, 10);
                  const typeTag =
                    node.type === "goal"
                      ? "GOAL"
                      : node.type === "project"
                        ? "PROJ"
                        : node.type === "commitment"
                          ? "PROMISE"
                          : "";
                  return (
                    <g
                      key={node.id}
                      style={{ cursor: "pointer" }}
                      onClick={() => setSelectedId(node.id)}
                      role="button"
                      tabIndex={0}
                      aria-label={`${node.label} (${node.type}): ${node.sublabel}`}
                    >
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={r + (active ? 6 : 0)}
                        fill="var(--tr-bg)"
                        stroke={node.color}
                        strokeWidth={active ? 2.5 : 1.5}
                      />
                      {typeTag && !isCom && (
                        <text
                          x={node.x}
                          y={node.y - 11}
                          textAnchor="middle"
                          fill={node.color}
                          fontSize={7.5}
                          fontWeight={600}
                          letterSpacing="0.06em"
                          fontFamily="var(--tr-font-mono)"
                        >
                          {typeTag}
                        </text>
                      )}
                      {isCom ? (
                        <>
                          <text
                            x={node.x}
                            y={node.y + 3}
                            textAnchor="middle"
                            fill={node.color}
                            fontSize={8}
                            fontWeight={600}
                            fontFamily="var(--tr-font-mono)"
                          >
                            {typeTag}
                          </text>
                          <text
                            x={node.x}
                            y={node.y + r + 15}
                            textAnchor="middle"
                            fill="var(--tr-text)"
                            fontSize={10}
                            fontWeight={600}
                            fontFamily="var(--tr-font-display)"
                          >
                            {shortLabel}
                          </text>
                        </>
                      ) : (
                        <>
                          <text
                            x={node.x}
                            y={node.y + (node.count !== undefined ? 3 : 4)}
                            textAnchor="middle"
                            fill="var(--tr-text)"
                            fontSize={isMe ? 14 : 10.5}
                            fontWeight={600}
                            fontFamily="var(--tr-font-display)"
                          >
                            {shortLabel}
                          </text>
                          {node.count !== undefined && (
                            <text
                              x={node.x}
                              y={node.y + 16}
                              textAnchor="middle"
                              fill="var(--tr-text-secondary)"
                              fontSize={9.5}
                              fontFamily="var(--tr-font-mono)"
                            >
                              {node.count}
                            </text>
                          )}
                        </>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          <aside className="surface-card" aria-label="Node inspector">
            <span className="tag lime" style={{ marginBottom: 10 }}>{selected.type.toUpperCase()}</span>
            <h2 className="card-title">{selected.label}</h2>
            <p className="space-sub" style={{ marginBottom: 16 }}>{selected.sublabel}</p>

            <h3 style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--tr-text-muted)", margin: "0 0 8px" }}>
              Relationships ({relatedEdges.length})
            </h3>
            <div className="task-list" style={{ marginBottom: 16 }}>
              {relatedEdges.map((edge) => {
                const otherId = edge.from === selected.id ? edge.to : edge.from;
                const other = nodeMap.get(otherId);
                return (
                  <button
                    key={edge.id}
                    className="task-row"
                    style={{ background: "var(--tr-bg-elevated)", border: "1px solid var(--tr-border)", cursor: "pointer" }}
                    onClick={() => other && setSelectedId(other.id)}
                  >
                    <span className="mono-meta">{edge.relation}</span>
                    <span className="task-row-title">{other?.label ?? otherId}</span>
                  </button>
                );
              })}
            </div>

            {linkedTasks.length > 0 && (
              <>
                <h3 style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--tr-text-muted)", margin: "0 0 8px" }}>
                  Linked Tasks ({linkedTasks.length})
                </h3>
                <div className="task-list">
                  {linkedTasks.map((t) => (
                    <button key={t.id} className="task-row" style={{ cursor: "pointer", background: "transparent", border: "1px solid var(--tr-border)" }} onClick={() => onOpenTaskId(t.id)}>
                      <span className="task-row-title">{t.title}</span>
                      <span className="mono-meta">{t.status}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </aside>
        </div>
      ) : (
        <section className="surface-card" aria-label="Atlas accessible list view">
          <p className="card-subtitle" style={{ marginBottom: 12 }}>
            Accessible table alternative displaying all local relationships without requiring spatial interaction.
          </p>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--tr-border-strong)", color: "var(--tr-text-muted)" }}>
                  <th style={{ padding: "8px 10px" }}>Type</th>
                  <th style={{ padding: "8px 10px" }}>Node</th>
                  <th style={{ padding: "8px 10px" }}>Detail</th>
                  <th style={{ padding: "8px 10px" }}>Connections</th>
                </tr>
              </thead>
              <tbody>
                {filteredNodes.map((n) => (
                  <tr key={n.id} style={{ borderBottom: "1px solid var(--tr-border)" }}>
                    <td style={{ padding: "10px" }}><span className="tag">{n.type}</span></td>
                    <td style={{ padding: "10px", fontWeight: 600 }}>{n.label}</td>
                    <td style={{ padding: "10px", color: "var(--tr-text-secondary)" }}>{n.sublabel}</td>
                    <td style={{ padding: "10px" }} className="mono-meta">
                      {edges.filter((e) => e.from === n.id || e.to === n.id).length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
