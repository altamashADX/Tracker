# ADR-0001: Modular Monolith & Dependency Direction

- **Status:** Accepted (Phase 0)
- **Date:** 2026-12-24

## Context

Tracker needs to support Desktop (Tauri 2 + React), Mobile (React Native + Expo), and staged Web PWA (Next.js) while keeping domain logic reliable, deterministic, testable, and independent of AI providers or storage drivers.

## Decision

Adopt a pnpm + Turborepo TypeScript monorepo structured as a modular monolith with strict one-way dependency flow:

`Platform UI → @tracker/application → Domain Engines → @tracker/domain / @tracker/contracts → @tracker/repositories ← @tracker/database`

- `@tracker/domain` has zero runtime dependencies.
- `@tracker/contracts` owns runtime Zod validation for domain inputs, backup envelopes, AI tools, and optional ADX OS integration messages.
- No distributed microservices or external event bus are introduced for the single-user local release.

## Consequences

- Domain engines run identically across Node tests, Tauri webviews, browsers, and future React Native runtimes.
- Storage and AI providers can be swapped without modifying domain logic.
