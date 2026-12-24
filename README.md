# Tracker

**Capture. Plan. Execute. Reflect.**

Tracker is an open-source, local-first personal productivity operating system built around four unified spaces — **NOW**, **FLOW**, **ATLAS**, and **ASSISTANT** — sharing a single local data model and deterministic scheduling/priority engines.

> Working name: Tracker (subject to trademark and domain checks before public launch; see [`docs/prd/Tracker_PRD_v1.0.md`](docs/prd/Tracker_PRD_v1.0.md)).

## Architecture

Dependency direction strictly enforces clean boundaries:

```text
Platform UI (apps/desktop)
  → Application Use Cases (@tracker/application)
    → Domain Engines (@tracker/priority-engine, @tracker/task-engine, @tracker/scheduling-engine, @tracker/event-engine)
      → Domain Types (@tracker/domain) & Contracts (@tracker/contracts)
        → Repository Interfaces (@tracker/repositories)
          ← Infrastructure Adapters (@tracker/database)
```

- **Local-first ownership:** No account, cloud subscription, or AI provider is required for core tasks, scheduling, commitments, reviews, or export/backup.
- **Deterministic reliability:** Priority scoring, conflict detection, scheduling proposals (`Plan Diff`), natural-language capture parsing, and reminders run locally with zero LLM dependency.
- **Signal Brutalism:** Editorial dark (`Obsidian #0B0E10`) and light (`Bone #EAE8DF`) themes with `Signal Lime #C5ED68`, `Ultraviolet #A99BFF` (AI indicators), and `Alert Coral #FF896D` (urgency), paired with Space Grotesk, Inter, and JetBrains Mono.
- **ADX OS Boundary:** Decoupled via versioned contracts in `@tracker/contracts`. Tracker never shares its private local database with ADX OS.

## Workspace Layout

```text
apps/
  desktop/               # React + Vite desktop UI (+ Tauri 2 native scaffold)
packages/
  domain/                # Core entities, enums, domain events, errors (zero runtime deps)
  contracts/             # Zod schemas: inputs, backup envelope v1, AI tools v1, ADX OS v1
  repositories/          # Repository & UnitOfWork interfaces
  database/              # SQLite DDL migrations (FTS5), Node SQLite adapter, Browser IndexedDB adapter, Memory adapter
  priority-engine/       # Deterministic P0–P4 priority calculation with explainable factors
  task-engine/           # Task lifecycle, subtasks, dependency cycle checks, NL capture parser
  scheduling-engine/     # Deterministic scheduler, conflict detection, Plan Diff
  event-engine/          # Transactional outbox & idempotent internal event dispatcher
  application/           # Use cases, validated AI tool registry, 100-thread retention, backup/restore
  design-tokens/         # Signal Brutalism tokens & CSS custom properties
  shared-ui/             # Shared accessible React primitives
docs/
  prd/                   # Tracker PRD v1.0 (.md, .docx) and Moodboard.png
  architecture/          # ADRs and Phase 0 validation spike notes
```

## Quick Start

Requires Node.js >= 22 and pnpm 12.

```bash
pnpm install
pnpm verify    # Runs build, strict typecheck, and Vitest test suite (including SQLite FTS5 integration tests)
pnpm dev       # Starts the desktop UI dev server
```

## Current Status (Phase 0 + Phase 1 Local Core)

Implemented and verified:
- Strict TypeScript pnpm + Turborepo monorepo with CI workflow and repository governance docs
- Versioned Zod schemas for domain inputs, backup envelopes, AI tools, and ADX OS integration contracts
- SQLite migration runner (`node:sqlite` + FTS5) and browser IndexedDB persistence adapter with integrity-checked JSON export/backup/restore (SHA-256)
- Deterministic priority engine, task/dependency/capture engine, scheduling engine with `Plan Diff`, and idempotent event outbox
- Local application layer with audit log, reminder deduplication/cancellation, validated local assistant tool registry (`Cloud AI Off` by default), and 100-thread conversation retention
- Signal Brutalism desktop app featuring **NOW**, **FLOW**, **ATLAS** (spatial graph + accessible list view), **ASSISTANT**, **Universal Command Surface** (`Ctrl+K`), **Focus Cocoon**, **Recovery Loop**, **Day Replay**, and **Settings & Data**

Not yet complete (explicitly tracked in the PRD roadmap):
- Native Tauri 2 binary packaging & OS notification plugins (scaffold config included under `apps/desktop/src-tauri/`)
- React Native + Expo mobile app (Phase 4)
- Local LLM / BYOK cloud provider network adapters (Phase 3) — current assistant runs in honest Local Deterministic Mode
- Optional encrypted multi-device sync (Phase 6; disabled by default)

## License

AGPL-3.0-only (subject to legal review prior to public release; see [`LICENSE`](LICENSE)).
