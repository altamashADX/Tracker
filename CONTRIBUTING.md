# Contributing to Tracker

Thank you for your interest in contributing to Tracker!

## Before Submitting Code

1. Review the product guardrails in `docs/prd/Tracker_PRD_v1.0.md` (Appendix C) — especially local-first data ownership, no silent cloud AI calls, deterministic core engines, and explicit ADX OS boundary separation.
2. Respect package dependency direction:
   - Domain and engine packages must remain free of React, Tauri, Expo, SQLite driver, or AI provider dependencies.
   - All consequential state changes go through `@tracker/application` use cases and record audit events.
3. Run verification locally before opening a PR:
   ```bash
   pnpm verify
   ```

## Licensing & DCO

Tracker targets `AGPL-3.0-only` (subject to legal review before public release). Formal DCO/CLA policy will be finalized prior to accepting external contributions at scale.

## Pull Requests

- Keep changes focused and small.
- Include unit or integration tests for domain rules, migrations, and acceptance tests (`AT-001` through `AT-030`).
- Never claim mocked integrations or untested platforms as production-ready.
