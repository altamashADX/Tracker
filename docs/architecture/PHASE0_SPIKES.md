# Phase 0 Technical Validation Spikes

| Spike | Status | Result / Notes |
|---|---|---|
| Monorepo & strict TS build | Validated | pnpm 12 + Turborepo + TypeScript 5.8 strict (`noUncheckedIndexedAccess`) |
| SQLite DDL, FK enforcement & FTS5 | Validated (Node 22 `node:sqlite`) | `DatabaseSync` supports FTS5 virtual tables, foreign keys, transactions, and deterministic migrations |
| Browser persistence adapter | Validated | IndexedDB-backed `TrackerStore` with automatic fallback warning for restricted contexts + SHA-256 backup envelope |
| Tauri 2 desktop scaffold | Scaffolded | Config and minimal Rust entry placed under `apps/desktop/src-tauri/`; native bundler & OS notification plugin verification pending host GUI/target toolchain |
| React Native + Expo boundary | Planned (Phase 4) | `@tracker/domain`, `@tracker/contracts`, engines, and `@tracker/design-tokens` carry zero DOM/Node-only imports |
| Local & cloud AI provider boundary | Validated (Local Deterministic Mode) | Validated tool registry (`@tracker/contracts`) enforces schemas & permissions outside parser; real Ollama/BYOK HTTP adapters pending Phase 3 |
| OS local notification reliability | Pending native targets | Reminder engine implements deduplication (`logicalKey`), quiet hours, and auto-cancellation; native OS push/alarm hooks pending Tauri/Expo plugins |
| Styling tokens (Signal Brutalism) | Validated | CSS custom properties in `@tracker/design-tokens` support both Obsidian dark and Bone light themes with `prefers-reduced-motion` |
