# ADR-0002: Local-First Storage Strategy

- **Status:** Accepted (Phase 0)
- **Date:** 2026-12-24

## Context

Native desktop and mobile targets require durable SQLite databases with foreign-key enforcement, ACID transactions, FTS5 full-text search, and versioned migrations. Browser previews and staged PWA builds run in browsers where IndexedDB (or OPFS SQLite-WASM) is available under browser quota/eviction rules.

## Decision

Define repository interfaces in `@tracker/repositories` with three clean adapters inside `@tracker/database`:

1. **Canonical SQLite DDL & migrations** (`migrations/v001_initial.sql`): relational schema covering all core PRD entities, indexes, foreign keys, `outbox_events`, `audit_events`, and FTS5 virtual tables.
2. **Node SQLite adapter** (`SqliteStore`, backed by built-in `node:sqlite` in Node >= 22): executes real SQLite DDL, foreign keys, transactions, FTS5 search, and tests backup/restore directly.
3. **Browser IndexedDB adapter** (`IndexedDbStore`) + **In-Memory adapter** (`MemoryStore`): powers the Vite desktop webview preview and unit tests using the exact same `TrackerStore` repository contract.
4. **Portable Backup Envelope v1**: JSON snapshot containing schema version, export timestamp, entity collections, and SHA-256 checksum verified on restore.

## Limitations Documented

- Native Tauri SQLite plugin (`tauri-plugin-sql` / `rusqlite`) and Expo SQLite (`expo-sqlite`) drivers remain scheduled for native runtime validation before native shipping.
- Browser IndexedDB storage is subject to browser quota and eviction policies; the UI exposes storage usage and encourages local JSON backups.
