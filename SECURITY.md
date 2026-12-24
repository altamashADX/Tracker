# Security Policy

## Reporting a Vulnerability

Please **do not** open public GitHub issues for security vulnerabilities, data-loss bugs, prompt-injection bypasses, or credential leakage.

Until the public security email address is published for Phase 5 public alpha, report vulnerabilities privately through GitHub's private vulnerability reporting on the `altamashADX/Tracker` repository.

## Core Security Boundaries

- **No plaintext secrets:** Never store API keys in logs, diagnostics, exports, or standard task/note tables.
- **Zero unauthorized AI tool execution:** All AI-proposed calls are schema-validated (`@tracker/contracts`) and permission-checked outside the model layer.
- **Cloud AI off by default:** Personal data must never leave the device silently when cloud AI is disabled.
- **Untrusted external content:** Imported notes, tasks, and attachments are treated strictly as data, never executable instructions.
