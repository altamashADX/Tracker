# ADR-0003: ADX OS Integration Boundary

- **Status:** Accepted (Phase 0)
- **Date:** 2026-12-24

## Context

Tracker is an independent open-source personal productivity OS (AGPL-3.0 direction). Future integration with ADX OS must never couple Tracker's private database to ADX OS or leak personal data by default.

## Decision

- Define versioned integration schemas (`AdxAssignmentEnvelopeV1`, `AdxProgressUpdateV1`, `AdxDeadlineProjectionV1`, and `AdxIntegrationScopeV1`) exclusively in `@tracker/contracts/adx`.
- Integration is disabled by default, requires explicit per-scope user authorization, separates personal and business identities, and is revocable at any time.
- No direct SQLite/database sharing is permitted. Legal review is required before connecting any proprietary ADX OS code to AGPL-covered Tracker components.
