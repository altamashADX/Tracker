import React from "react";

export function TrackerLogo({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <path d="M5 7.5H27L24.5 12.5H7.5L5 7.5Z" fill="var(--tr-accent)" />
      <path d="M14.2 14H20.8L14.8 25.5L9.8 25.5L14.2 14Z" fill="var(--tr-accent)" opacity="0.92" />
    </svg>
  );
}

export function ProgressRing({
  percent,
  size = 54,
  stroke = 5,
}: {
  percent: number;
  size?: number;
  stroke?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--tr-border-strong)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--tr-accent)"
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span
        style={{
          position: "absolute",
          inset: 0,
          display: "grid",
          placeItems: "center",
          fontFamily: "var(--tr-font-mono)",
          fontSize: 11,
          fontWeight: 600,
          color: "var(--tr-text)",
        }}
      >
        {clamped}%
      </span>
    </div>
  );
}

export function PriorityBadge({ level }: { level: number }) {
  const label = `P${level}`;
  const isCritical = level === 0;
  const isHigh = level === 1;
  const style: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    padding: "2px 6px",
    borderRadius: "var(--tr-radius-xs)",
    fontFamily: "var(--tr-font-mono)",
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: "0.02em",
    background: isCritical
      ? "var(--tr-alert-soft)"
      : isHigh
        ? "var(--tr-accent-soft)"
        : "transparent",
    color: isCritical
      ? "var(--tr-alert)"
      : isHigh
        ? "var(--tr-accent)"
        : "var(--tr-text-secondary)",
    border: `1px solid ${isCritical ? "var(--tr-alert)" : isHigh ? "var(--tr-accent)" : "var(--tr-border)"}`,
  };
  return <span style={style}>{label}</span>;
}
