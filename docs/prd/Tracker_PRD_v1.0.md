---
title: TRACKER
subtitle: Product Requirements Document
author: Tracker Product Team
date: 24 December 2026
subject: Local-first AI personal productivity operating system
---

\newpage

# Document control

| Item | Decision |
|---|---|
| Product name | Tracker (working name; trademark and domain checks required before public launch) |
| Initial audience | Individual users; single-user experience first |
| Core experience | Four spaces: NOW, FLOW, ATLAS and ASSISTANT |
| Design direction | Signal Brutalism: expressive, futuristic, editorial, calm to use |
| AI execution | Hybrid: local inference and user-authorised cloud providers |
| Data architecture | Local-first; device is the source of truth for offline use |
| Native database | SQLite |
| Browser storage | IndexedDB or supported SQLite-WASM implementation |
| Synchronisation | Optional; disabled by default |
| Conversation retention | Up to 100 recent conversation threads by default, with export and user-controlled retention |
| Open-source licence | AGPL-3.0, subject to legal review |
| Monetisation | Free open-source application; optional Tracker Plus and usage-based hosted AI |
| Future integration | Versioned contracts and adapters for optional ADX OS integration; no direct database coupling |

# 1. Executive summary

Tracker is an open-source, local-first personal productivity operating system for people who want one simple place to capture, organise, schedule, execute and review the responsibilities in their lives.

Tracker combines task management, intelligent scheduling, calendar planning, commitments, follow-ups, goals, notes, personal memory, notifications and a personalised AI assistant. Its defining product decision is to keep the interface simple while doing organisational work in the background.

The user should not have to choose a module, fill out a long form, manually calculate priority or maintain a complicated dashboard before recording an obligation. They should be able to type or speak naturally. Tracker should interpret the request, create a proposed structured record, validate it, and either apply safe actions or ask for clarification or approval.

Tracker is local-first, not local-only. Core productivity operations must work without an account, cloud subscription or AI provider. Users may opt into cloud AI, encrypted synchronisation, hosted backups and other managed services. The product must be transparent about what data leaves the device.

The initial release is designed for one person managing their own life. It is not an enterprise task system or multi-user workspace. The architecture must, however, preserve clean interfaces and versioned contracts so Tracker can later integrate with ADX OS without becoming dependent on it or exposing personal data by default.

The business model is open-source core plus paid convenience and infrastructure. The free application must remain genuinely useful. Subscriptions must not hold local tasks, calendar data, exports or basic productivity features hostage.

# 2. Product vision and positioning

## 2.1 Vision

Make personal productivity effortless by moving the complexity of organising work from the user into an intelligent, reliable system.

## 2.2 Positioning

Tracker is not another checklist with an AI chatbot attached. It is a personal operating environment where the task engine, scheduling engine, memory, notification system and assistant operate over one coherent personal data model.

## 2.3 Product promise

- Capture information in seconds.
- Know what deserves attention now.
- See a realistic plan for available time.
- Keep promises and follow-ups visible.
- Get contextual assistance when useful.
- Retain ownership and portability of personal data.
- Continue using core features offline.

## 2.4 Product principles

1. **Simple outside, sophisticated inside.** The interface exposes only the controls needed for the current task.
2. **Local-first ownership.** Core data is stored on the user's device and is usable without cloud services.
3. **AI is an assistant, not an authority.** AI proposes and interprets; validated application services enforce rules and permissions.
4. **Deterministic reliability.** Scheduling, reminders, persistence and priority calculations must not depend on an AI model being available.
5. **No silent surprises.** Important changes, external communication and data sharing are visible and permission-controlled.
6. **One source of truth.** A task or commitment is represented once and connected to related records.
7. **Low interaction cost.** Sensible defaults and progressive disclosure replace repetitive setup.
8. **User control.** Data export, backup, deletion, AI provider choice and optional sync are first-class capabilities.
9. **Trust over lock-in.** The product remains useful without a paid plan.
10. **Integration without dependency.** Future business integrations use explicit contracts, not shared private databases.

# 3. Goals, non-goals and success measures

## 3.1 Product goals

- Provide a fast, natural universal capture experience.
- Make daily priorities and the next meaningful action immediately understandable.
- Create realistic schedules from fixed events, deadlines, task estimates and user preferences.
- Track commitments and follow-ups, not only tasks.
- Provide a personalised assistant with explicit, inspectable context and permissions.
- Work offline for core productivity on supported platforms.
- Store personal data locally by default.
- Support optional synchronisation and hosted services without making them mandatory.
- Offer an original interface that is visually distinctive but calm and accessible.
- Establish a stable integration boundary for future ADX OS workflows.

## 3.2 Non-goals for the initial product

- Multi-user collaboration, shared workspaces or enterprise administration.
- Payroll, accounting, ERP or CRM functionality.
- Mandatory cloud accounts or cloud databases.
- Mandatory AI subscriptions or a mandatory model provider.
- Social feeds, public profiles or gamified leaderboards.
- A complex user-authored automation programming environment.
- Continuous background AI agents that consume resources or interrupt users.
- Direct coupling between Tracker's personal database and ADX OS.
- Guaranteeing arbitrary background execution on mobile platforms where the operating system does not permit it.

## 3.3 Success measures

The product should be evaluated on retained daily usefulness, not feature count or GitHub stars alone.

| Metric | Definition | Initial target or decision rule |
|---|---|---|
| Activation | New user creates a task and sees it in NOW or FLOW | Establish baseline during alpha; minimise time and steps |
| Time to capture | Time from opening capture to saved item | Common capture should take seconds, without a multi-step form |
| 7-day retention | Activated users returning in the first week | Track by release cohort; investigate steep drop-off |
| 30-day retention | Activated users still using Tracker after 30 days | Primary product-market signal |
| Schedule acceptance | Suggested time blocks accepted versus dismissed | Segment by task type and user settings |
| Reminder reliability | Correctly scheduled local reminders triggered under supported OS conditions | No known silent loss; document platform limitations |
| Data integrity | Data surviving restart, migration, backup and restore | Zero accepted silent-loss scenarios |
| Core offline success | Core flows completed with network disabled | Must pass release acceptance tests |
| AI action safety | Invalid or unauthorised tool calls blocked | 100% of tested prohibited actions blocked |
| Subscription conversion | Free active users choosing paid services | Measure only after retention and value are established |
| Cost per paid user | Hosting, sync, support and AI cost per subscriber | Paid plans must have sustainable gross margins |

Targets that depend on real-world user behaviour must be baselined during alpha rather than invented before testing.

# 4. Target users and jobs to be done

## 4.1 Initial users

- Students balancing classes, assignments, exams and personal routines.
- Entrepreneurs balancing projects, clients, sales, administration and personal goals.
- Freelancers managing deliverables, client promises and follow-ups.
- Professionals managing meetings, deadlines and personal development.
- Individuals who want a privacy-conscious, locally stored productivity system.

## 4.2 Primary jobs to be done

- When I remember something, I want to capture it immediately without deciding where it belongs.
- When I start my day, I want to know what matters most and what I can realistically complete.
- When plans change, I want a revised schedule that respects fixed commitments and asks before important changes.
- When I promise someone something, I want that promise tracked until it is fulfilled or explicitly renegotiated.
- When I ask my assistant a question, I want it to use relevant personal context and distinguish recorded facts from guesses.
- When I am offline, I still want to access and manage my personal productivity data.
- When I stop using a paid service, I still want my local data and core application to work.

## 4.3 Experience constraints

- Users may have limited time and attention.
- Users may use low- or mid-range phones and computers.
- Users may not have an AI subscription or powerful local hardware.
- Users may have inconsistent internet access.
- Users should not need to understand project-management terminology.
- Some tasks and commitments are sensitive and should not be shared with cloud providers by default.

# 5. Product experience architecture

Tracker has four primary spaces. They are four views of the same underlying personal system, not separate modules with duplicated records.

## 5.1 NOW — live personal command surface

**Purpose:** Answer “What deserves my attention now?”

Required elements:
- Current mission or recommended next action.
- Top priorities for the day.
- Next scheduled item.
- Upcoming deadlines.
- Overdue items requiring review.
- Commitments and follow-ups needing attention.
- Available-time and workload signal.
- Contextual assistant suggestions.
- Universal capture entry point.

Behaviour:
- Adapt to current time, calendar state and task state.
- Show a clear next action rather than an overwhelming list.
- Allow a user to start focus, complete, defer, inspect or reschedule an item.
- Surface urgent matters without turning the screen into a notification feed.
- Allow users to hide or reorder secondary information while retaining a strong default.

## 5.2 FLOW — time and scheduling environment

**Purpose:** Answer “How is my time organised, and what can realistically fit?”

Required features:
- Day, week, month and agenda views.
- Continuous timeline or time-ribbon primary view.
- Fixed events and flexible task blocks.
- Unscheduled task queue.
- Drag-and-drop and accessible alternatives.
- Resize and move time blocks.
- Working hours and availability rules.
- Breaks and optional buffer time.
- Conflict detection.
- Deadline and overload indicators.
- Proposed schedule changes.
- Before-and-after Plan Diff.

Scheduling rules:
- Fixed events are not moved by automatic planning.
- User-locked blocks are not changed without approval.
- A task is not scheduled beyond its deadline unless the user explicitly permits it.
- Insufficient capacity must be shown honestly.
- The scheduler must explain why work was placed, moved or left unscheduled.

## 5.3 ATLAS — personal relationship map

**Purpose:** Answer “How are my goals, projects, tasks, people and decisions connected?”

ATLAS is an exploratory view, not a mandatory task-management interface.

Entities may include:
- Goals and milestones.
- Projects and tasks.
- Commitments and follow-ups.
- Contacts.
- Notes and decisions.
- Calendar events where useful.

Required interactions:
- Pan and zoom.
- Search and filter.
- Inspect a node in a contextual panel.
- Navigate to the underlying record.
- Display typed relationships.
- Avoid visual overload when many records exist.
- Provide a list-based alternative for accessibility and faster operation.

Implementation should use the relational database as the source of truth. A graph database is not required for the initial release.

## 5.4 ASSISTANT — one personalised conversational interface

**Purpose:** Let users ask, capture, plan, review and perform permitted actions through natural interaction.

Examples:
- “What should I work on now?”
- “Plan tomorrow around my fixed events.”
- “What have I been postponing?”
- “Break this project into tasks.”
- “What did I decide about this?”
- “I have 30 minutes free. What can I finish?”
- “Show commitments I am waiting on.”

The assistant should automatically infer whether the user is asking, capturing, planning or reviewing. Users should not need to select a mode before every request.

Assistant output may include structured schedule proposals, task breakdowns, comparisons, linked records and approval cards rather than plain text alone.

## 5.5 Universal Command Surface

Available from every primary space.

Inputs:
- Text.
- Voice transcription.
- Shared content from other applications where supported.
- Image and document attachments in supported releases.

The command surface should support task capture, search, navigation and assistant requests. It must preserve the original captured text and show what structured records were created.

## 5.6 Focus Cocoon

A distraction-reduced execution mode containing:
- One active task.
- Task objective and relevant notes.
- Timer or focus-session control.
- Essential supporting attachments.
- Pause, complete and exit actions.
- Next action when the session ends.

Focus mode must not hide critical accessibility controls or make task editing impossible.

## 5.7 Recovery Loop

When work is unfinished, Tracker should offer simple recovery decisions:
- **Keep:** retain the current date or plan.
- **Move:** choose or accept a new time.
- **Split:** break the task into smaller actions.
- **Drop:** cancel or archive with an explicit reason where useful.

Do not carry overdue work forward indefinitely without review. Do not automatically delete or cancel important commitments.

## 5.8 Day Replay

Provide an optional review of planned versus actual activity using task state changes and explicitly tracked focus sessions. Do not infer detailed activity from device surveillance. Users control whether focus time is tracked.

# 6. Functional requirements

Priority labels:
- **P0 — Release critical:** required for the first usable stable release.
- **P1 — Important:** expected in the first major release or shortly after.
- **P2 — Later:** planned capability that must not delay the core product.

## 6.1 Capture and intake

| ID | Priority | Requirement |
|---|---|---|
| CAP-001 | P0 | User can create a task from a single text-entry surface. |
| CAP-002 | P0 | Original captured text is retained as source context. |
| CAP-003 | P0 | User can create a task without completing optional metadata fields. |
| CAP-004 | P0 | Dates and times are interpreted using the user's configured timezone. |
| CAP-005 | P0 | Ambiguous or missing critical dates are not silently invented. |
| CAP-006 | P0 | User can review, edit or undo AI-generated extraction. |
| CAP-007 | P1 | Voice input and transcription are supported on platforms that provide suitable APIs. |
| CAP-008 | P1 | User can attach images and documents to captured items. |
| CAP-009 | P1 | Platform share-sheet or quick-capture integration is available where supported. |
| CAP-010 | P2 | Browser extension or broader system-wide capture integrations. |

## 6.2 Tasks and projects

| ID | Priority | Requirement |
|---|---|---|
| TSK-001 | P0 | Create, view, edit, complete, cancel and archive tasks. |
| TSK-002 | P0 | Support subtasks and parent-child relationships. |
| TSK-003 | P0 | Support projects and project-linked tasks. |
| TSK-004 | P0 | Support due date, optional start date and estimated duration. |
| TSK-005 | P0 | Support task status: Inbox, Ready, Scheduled, In Progress, Completed, Waiting, Blocked, Cancelled and Archived. |
| TSK-006 | P0 | Support deterministic priority levels P0–P4. |
| TSK-007 | P0 | Preserve manual priority overrides. |
| TSK-008 | P0 | Support task dependencies and identify blocked tasks. |
| TSK-009 | P1 | Support recurrence rules and generate occurrences safely. |
| TSK-010 | P1 | Support tags, notes and attachments. |
| TSK-011 | P1 | Record task state history and source. |
| TSK-012 | P1 | Support time estimates and optional actual-time tracking. |

## 6.3 Priority engine

| ID | Priority | Requirement |
|---|---|---|
| PRI-001 | P0 | Calculate suggested priority without requiring AI. |
| PRI-002 | P0 | Consider importance, urgency, deadline proximity, dependencies and consequence where known. |
| PRI-003 | P0 | Explain the main factors behind a suggested priority. |
| PRI-004 | P0 | Allow a user override that remains in effect until changed. |
| PRI-005 | P1 | Learn preferred planning patterns from user-approved history without changing explicit preferences. |

## 6.4 Calendar and scheduling

| ID | Priority | Requirement |
|---|---|---|
| SCH-001 | P0 | Provide day, week and agenda views; month view may follow if needed for first release. |
| SCH-002 | P0 | Support fixed events and flexible task blocks. |
| SCH-003 | P0 | Store user working hours and availability. |
| SCH-004 | P0 | Detect overlapping events and impossible task placements. |
| SCH-005 | P0 | Generate realistic schedule proposals from available time and task constraints. |
| SCH-006 | P0 | Never automatically move fixed or user-locked events. |
| SCH-007 | P0 | Show unscheduled work and insufficient capacity. |
| SCH-008 | P0 | Preview meaningful changes using Plan Diff before applying them. |
| SCH-009 | P1 | Support drag, resize and move interactions with accessible alternatives. |
| SCH-010 | P1 | Support recurring events and buffer rules. |
| SCH-011 | P1 | Replan after a missed task or changed availability. |
| SCH-012 | P2 | Optional external calendar integrations and two-way sync. |

## 6.5 Commitments and follow-ups

| ID | Priority | Requirement |
|---|---|---|
| COM-001 | P0 | Create a commitment linked to a task, project, contact or source. |
| COM-002 | P0 | Store who or what the commitment concerns, its status and optional due date. |
| COM-003 | P0 | Support follow-up records with a next action and follow-up date. |
| COM-004 | P0 | Surface due and overdue commitments in NOW. |
| COM-005 | P0 | Preserve commitments until fulfilled, cancelled or explicitly renegotiated. |
| COM-006 | P1 | Show waiting-for-response and pending-approval states. |
| COM-007 | P1 | Support contact records and limited personal notes. |

## 6.6 Goals, habits and review

| ID | Priority | Requirement |
|---|---|---|
| GOL-001 | P1 | Create goals and milestones. |
| GOL-002 | P1 | Link goals to projects and tasks. |
| GOL-003 | P1 | Support recurring habits and completion history. |
| GOL-004 | P1 | Generate daily review from recorded activity and open work. |
| GOL-005 | P1 | Generate weekly review covering progress, unfinished work and upcoming priorities. |
| GOL-006 | P2 | Monthly and quarterly reviews with trend analysis. |

## 6.7 Personal knowledge and memory

| ID | Priority | Requirement |
|---|---|---|
| MEM-001 | P1 | Store notes and decisions locally. |
| MEM-002 | P1 | Support full-text search across supported personal records. |
| MEM-003 | P1 | Link notes and decisions to tasks, projects, goals and contacts. |
| MEM-004 | P1 | Allow the assistant to retrieve relevant stored context with source attribution. |
| MEM-005 | P1 | Separate conversation history, persistent memory and knowledge records. |
| MEM-006 | P1 | Let users inspect, edit, confirm and delete persistent memory items. |
| MEM-007 | P1 | Distinguish confirmed facts from AI inferences. |

## 6.8 Conversation history

| ID | Priority | Requirement |
|---|---|---|
| CHAT-001 | P0 | Store conversations locally by default. |
| CHAT-002 | P0 | Retain up to 100 recent conversation threads by default. |
| CHAT-003 | P0 | Make retention configurable within documented product limits. |
| CHAT-004 | P0 | Provide search, export and deletion for conversation history. |
| CHAT-005 | P1 | Preserve source links for user-approved memories derived from a conversation without retaining unlimited chat history. |
| CHAT-006 | P1 | Apply retention predictably and never silently delete data outside the displayed policy. |

## 6.9 Notifications

| ID | Priority | Requirement |
|---|---|---|
| NOT-001 | P0 | Schedule local reminders for supported platform capabilities. |
| NOT-002 | P0 | Cancel or update reminders when their target record changes state. |
| NOT-003 | P0 | Prevent duplicate reminder scheduling for the same logical occurrence. |
| NOT-004 | P0 | Support quiet hours and user notification preferences. |
| NOT-005 | P0 | Maintain notification delivery and acknowledgement state where the platform exposes it. |
| NOT-006 | P0 | Retry recoverable background failures where supported. |
| NOT-007 | P0 | Clearly communicate platform limitations and permission state. |
| NOT-008 | P1 | Support reminder escalation policies that stop when the item is resolved. |

## 6.10 AI assistant

| ID | Priority | Requirement |
|---|---|---|
| AI-001 | P0 | Provide one conversational interface across Tracker. |
| AI-002 | P0 | Support hybrid local and cloud provider architecture. |
| AI-003 | P0 | Allow the user to disable cloud AI completely. |
| AI-004 | P0 | Never silently route private context to a cloud provider against user settings. |
| AI-005 | P0 | Use structured, validated tool calls. |
| AI-006 | P0 | Enforce permissions outside the language model. |
| AI-007 | P0 | Support task capture and contextual task search. |
| AI-008 | P0 | Support planning proposals and review summaries. |
| AI-009 | P0 | Continue core productivity operations when AI is unavailable. |
| AI-010 | P1 | Support local-model adapters where hardware and runtime permit. |
| AI-011 | P1 | Support user-provided API credentials stored using platform-appropriate secure storage. |
| AI-012 | P1 | Show provider, model and external-data-use status. |
| AI-013 | P1 | Support usage and cost visibility for metered cloud providers. |
| AI-014 | P1 | Provide source-aware memory retrieval. |

## 6.11 Storage, portability and synchronisation

| ID | Priority | Requirement |
|---|---|---|
| DAT-001 | P0 | Persist native data in a local database. |
| DAT-002 | P0 | Persist browser data using a supported browser storage adapter. |
| DAT-003 | P0 | Support data export in documented formats. |
| DAT-004 | P0 | Support backup and restore with integrity verification. |
| DAT-005 | P0 | Display storage usage and backup health. |
| DAT-006 | P0 | Provide a clear recovery path for database or backup failures. |
| DAT-007 | P1 | Allow optional encrypted synchronisation. |
| DAT-008 | P1 | Detect sync conflicts and prevent silent overwrites. |
| DAT-009 | P1 | Allow device revocation and sync disablement. |
| DAT-010 | P2 | Offer self-hosted sync deployment after the local product is stable. |

# 7. User journeys

## Journey A: Capture a thought

1. User opens the universal command surface.
2. User types or dictates a natural-language statement.
3. Tracker parses likely task, commitment, date and relationship candidates.
4. Tracker validates the interpretation.
5. If details are sufficient, it creates the appropriate record and shows a compact confirmation.
6. If a critical detail is ambiguous, it asks one concise question.
7. The new record appears in NOW or the relevant view.

Acceptance: common task capture must not require users to navigate a multi-step form.

## Journey B: Start the day

1. User opens NOW.
2. Tracker displays a concise briefing based on local records.
3. The next meaningful action is prominent.
4. Upcoming commitments and schedule pressure are visible.
5. User starts the suggested task or selects another action.

Acceptance: a first-time user should understand what to do next without reading a manual.

## Journey C: Replan after disruption

1. A task is missed or availability changes.
2. Tracker identifies affected time blocks.
3. Scheduler calculates valid alternatives.
4. Tracker presents a Plan Diff explaining what changes and what remains fixed.
5. User approves or rejects the proposal.
6. The database transaction applies the approved changes and records an audit event.

Acceptance: no confirmed fixed event or important deadline is silently changed.

## Journey D: Track a promise

1. User captures a promise or obligation.
2. Tracker creates or proposes a commitment record.
3. The commitment is linked to a contact, project or task where appropriate.
4. A follow-up date may be suggested when the user has provided enough context.
5. NOW surfaces the commitment when it requires attention.
6. The user marks it fulfilled, renegotiated or cancelled.

Acceptance: the commitment remains visible until explicitly resolved.

## Journey E: Ask the assistant for context

1. User asks a question about a previous decision or project.
2. Tracker searches authorised local records and memory.
3. Assistant returns a concise answer with links or references to source records.
4. If no reliable record exists, it says so rather than inventing an answer.

Acceptance: retrieval must distinguish sourced information from inference.

# 8. Visual design and UX requirements

## 8.1 Creative direction: Signal Brutalism

Tracker should be visually recognisable and expressive without becoming noisy.

Visual influences:
- Editorial and Swiss-inspired typography.
- Industrial instrument panels.
- Spatial information visualisation.
- Restrained futuristic motion.
- Architectural negative space.
- Strong numerical and typographic hierarchy.

## 8.2 Initial colour tokens

| Token | Value | Use |
|---|---|---|
| Obsidian | #0B0E10 | Primary dark background |
| Graphite | #161D20 | Secondary surfaces |
| Bone | #EAE8DF | Light text and light theme surface |
| Signal Lime | #C5ED68 | Primary action and forward movement |
| Ultraviolet | #A99BFF | AI and intelligence indicators |
| Alert Coral | #FF896D | Urgency and attention |

These are initial brand tokens. Accessibility contrast must be measured and adjusted where necessary. Semantic meaning must not depend on colour alone.

## 8.3 Typography and layout

- Use a distinctive display style for major editorial headings.
- Use highly readable UI typography for controls and dense data.
- Use monospaced metadata sparingly for time, status and identifiers.
- Use asymmetric layouts only where they improve hierarchy.
- Prefer strong negative space over decorative cards.
- Use thin dividers and restrained surfaces.
- Avoid excessive rounded cards, generic gradients and unnecessary glass effects.

## 8.4 Motion

Motion should communicate state changes:
- Timeline transitions.
- Task completion.
- Schedule movement.
- Focus mode entry and exit.
- Spatial navigation in ATLAS.
- Assistant proposals and approvals.

Respect reduced-motion settings. Motion must not delay essential actions or reduce performance on low-end devices.

## 8.5 Navigation

Desktop primary spaces: NOW, FLOW, ATLAS, ASSISTANT.

Mobile primary spaces: Now, Flow, Atlas, Ask.

Global command capture and search must remain accessible. Advanced capabilities should appear contextually rather than as a large permanent navigation tree.

## 8.6 Accessibility

- Keyboard navigation on desktop and web.
- Screen-reader labels and logical reading order.
- Visible focus states.
- Sufficient text and control contrast.
- Touch targets suitable for mobile use.
- Reduced-motion mode.
- Non-colour status indicators.
- List-based alternative to spatial graph interactions.
- Clear error, offline, loading and empty states.

Target WCAG 2.2 AA as the accessibility design objective, with conformance verified through testing rather than assumed.

# 9. Technical architecture

## 9.1 Architecture approach

Use a modular monolith and shared domain packages initially. Avoid distributed microservices until a demonstrated scale or deployment requirement justifies them.

Dependency direction:

**Platform UI → Application use cases → Domain → Repository interfaces**

Infrastructure adapters implement repository and provider interfaces. Domain logic must not depend directly on React, Tauri, Expo, SQLite drivers or a specific AI provider.

## 9.2 Proposed technology stack

| Layer | Direction |
|---|---|
| Language | TypeScript with strict checks |
| Monorepo | pnpm + Turborepo |
| Desktop | Tauri 2 + React |
| Mobile | React Native + Expo |
| Web | Next.js PWA, staged after core native clients |
| Styling | Tailwind CSS and NativeWind where suitable |
| State | Zustand for client state; avoid duplicating persistent domain state |
| Validation | Zod or equivalent runtime schemas |
| Native database | SQLite with platform-appropriate driver |
| Browser storage | IndexedDB or supported SQLite-WASM adapter |
| Search | SQLite full-text search where supported; browser-specific equivalent |
| AI | Provider-independent orchestration and validated tool registry |
| Tests | Vitest, Playwright and Maestro or equivalent platform test tooling |
| CI/CD | GitHub Actions |

The proposed stack must be validated with technical spikes, especially native SQLite drivers, Expo/Tauri integration boundaries, notification scheduling and local model availability. Avoid forcing one storage driver or UI framework across incompatible runtimes.

## 9.3 Repository structure

```text
tracker/
  apps/
    desktop/
    mobile/
    web/                 # staged release
  packages/
    domain/
    contracts/
    application/
    database/
      sqlite/
      browser/
      migrations/
    repositories/
    task-engine/
    priority-engine/
    scheduling-engine/
    event-engine/
    notification-engine/
    ai-core/
    ai-providers/
    memory-engine/
    search/
    integrations/
    sync-engine/
    platform-adapters/
    design-tokens/
    shared-ui/
  docs/
  tests/
  scripts/
  .github/
```

The exact package boundaries may be adjusted after repository inspection, but domain and platform dependencies must remain explicit.

## 9.4 Event-driven application logic

Important state changes should create internal domain events, including:
- TASK_CAPTURED
- TASK_UPDATED
- TASK_COMPLETED
- DEADLINE_APPROACHING
- COMMITMENT_CREATED
- FOLLOWUP_DUE
- CALENDAR_CONFLICT_DETECTED
- SCHEDULE_PROPOSED
- SCHEDULE_CHANGED

Handlers should be idempotent where possible. Use transactional outbox or equivalent durable event recording for operations where a committed database change must reliably trigger downstream local work.

Do not create a distributed event bus for the initial single-user local product.

## 9.5 Deterministic scheduling engine

Inputs:
- Fixed events.
- Available time.
- Working hours.
- Task estimates.
- Deadlines.
- Priority.
- Dependencies.
- User-locked blocks.
- Preferred work periods.
- Break and buffer rules.

Outputs:
- Proposed time blocks.
- Unscheduled tasks.
- Conflicts.
- Capacity warnings.
- Explanation of placement and rejected alternatives.

The AI may interpret requests and explain recommendations, but the scheduling engine calculates and validates feasible placements.

## 9.6 AI architecture

Use one assistant interface with modular capabilities, not many always-running agents.

Logical capabilities:
- Task interpretation.
- Planning.
- Accountability.
- Knowledge retrieval.
- Reviews.
- Research.
- Decision support.
- Communication drafting.

AI tool lifecycle:
1. Interpret user intent.
2. Generate a structured proposal.
3. Validate schema and referenced records.
4. Check permission and privacy policy.
5. Preview or perform a safe automatic action.
6. Execute through application services and database transactions.
7. Record source, outcome and audit information.
8. Provide undo where technically safe.

AI must not have direct unrestricted database access.

## 9.7 AI provider strategy

Support:
- Local model adapters where a suitable runtime and hardware exist.
- Cloud provider adapters.
- User-configured compatible endpoints.
- Bring-your-own-key configuration.
- Optional hosted AI usage through Tracker services.

Provider selection must honour privacy settings. If a user has disabled cloud processing, local-provider failure must not silently trigger a cloud fallback.

Mobile local inference is device-dependent. The product must disclose model requirements and should not promise that every phone can run every model.

## 9.8 Background processing

Core background work:
- Reminder generation.
- Recurrence materialisation.
- Overdue-state evaluation.
- Local schedule recalculation triggers.
- Backup checks.
- Sync queue processing when enabled.

Do not assume arbitrary continuous execution on Android, iOS or browsers. Use platform-supported scheduling and background-task mechanisms, document constraints and make the local state recoverable when the app resumes.

# 10. Data model

The schema is relational-first. The Personal Graph is derived from entity relationships rather than requiring a dedicated graph database.

## 10.1 Core entities

| Entity | Purpose | Principal relationships |
|---|---|---|
| UserProfile | Local user identity and preferences | Owns personal records |
| Task | Actionable work | Project, parent task, dependencies, goal, event |
| Project | Group of related work | Tasks, goal, contacts, notes |
| TaskDependency | Dependency between tasks | Predecessor and successor task |
| CalendarEvent | Fixed or external event | Contact, project, source integration |
| TimeBlock | Scheduled task interval | Task or event |
| AvailabilityRule | Recurring availability | User profile |
| Goal | Desired outcome | Milestones, projects and tasks |
| Milestone | Measurable checkpoint | Goal, project |
| Habit | Recurring routine | Habit entries |
| Commitment | Promise or obligation | Contact, task, project, source |
| FollowUp | Next action for an external dependency | Commitment, contact, task |
| Contact | Person or organisation reference | Commitments, projects, notes |
| Note | Personal knowledge | Linked entities and attachments |
| Decision | Recorded decision and rationale | Notes, projects, source |
| Attachment | File metadata and storage reference | Linked records |
| Conversation | AI conversation thread | Messages and memory sources |
| Message | Conversation message | Conversation |
| MemoryItem | User-visible persistent context | Source conversation and linked records |
| Reminder | Scheduled notification instruction | Task, commitment, event or habit |
| NotificationDelivery | Delivery attempt and status | Reminder and channel |
| AutomationRule | Local rule configuration | Trigger and action definitions |
| IntegrationConnection | Connected provider metadata | External account and sync state |
| DeviceIdentity | Device used for optional sync | Sync protocol |
| AuditEvent | Record of consequential changes | Actor, entity and source |
| EntityRelationship | Typed relationship for ATLAS | Source and target entity |

## 10.2 Data design requirements

- Stable record IDs.
- Explicit ownership and source fields.
- UTC instants plus timezone-aware recurrence definitions.
- Foreign-key enforcement where supported.
- Indexed common lookup paths.
- Transactional writes.
- Versioned migrations.
- Soft-delete or tombstone semantics where sync requires them.
- Safe attachment references and checksums.
- User-visible retention policy.

## 10.3 Conversation retention

Default retention: up to 100 recent conversation threads.

- Retention must be visible and configurable within documented limits.
- Users can search, export, archive and delete threads.
- When the cap is reached, the oldest eligible thread is selected according to the displayed policy.
- The product must not silently exceed the stated cap through hidden pinned exceptions.
- Before automatic purging, preserve only explicitly user-approved memory items and source metadata required for those items.
- Users must be able to export a conversation before deletion.

Persistent memory is separate from conversation retention. Memory items must be inspectable, editable and deletable.

## 10.4 Database and recovery

Native storage uses SQLite with appropriate transaction settings, indexes and migrations. Browser storage must use a supported durable browser storage adapter and explain quota/eviction limitations.

Required:
- Database integrity checks.
- Backup creation and validation.
- Restore workflow.
- Storage usage display.
- Low-storage warnings.
- Migration rollback or recovery strategy.
- Safe cleanup of orphaned attachments.

# 11. Local-first and optional synchronisation

## 11.1 Local-first behaviour

- No account required for local use.
- Core records are stored on the device.
- Core task and planning features work offline.
- AI is optional for deterministic productivity operations.
- User can export and back up data without subscribing.

## 11.2 Synchronisation direction

Synchronisation is optional and disabled by default. It is not required for the first stable local release.

Future sync requirements:
- Device identity and revocation.
- Versioned protocol.
- Encrypted transport and end-to-end encryption design.
- Minimal server-side metadata.
- Per-record revisions or change log.
- Conflict detection.
- Deterministic conflict handling for safe cases.
- User-visible resolution for meaningful conflicts.
- Retry and offline queues.
- Deletion propagation.

Do not assume last-write-wins is safe for every entity. Sync must never silently overwrite important user-authored records.

## 11.3 Browser storage limitations

Browser data may be subject to quota and eviction policies. The web edition must clearly explain persistence limits and encourage exports or optional backup. Browser persistence must not be represented as equivalent to a native database on every device.

# 12. Platform strategy

## 12.1 Platform priorities

1. Desktop application with complete local core.
2. Android application with high-quality capture and notification experience.
3. macOS and Linux release validation.
4. iOS implementation and platform-specific background validation.
5. Browser PWA after storage and notification behaviour are validated.

All platforms should be represented in architecture and contracts from the beginning, but release should be staged.

## 12.2 Desktop

Proposed technology: Tauri 2 + React.

Capabilities:
- Local SQLite.
- System notifications.
- Background helper where supported.
- Startup preference.
- System tray where supported.
- Global shortcuts where supported.
- File attachments.
- Native installers and signed releases where practical.

## 12.3 Mobile

Proposed technology: React Native + Expo, with native modules where required.

Capabilities:
- Local SQLite.
- Quick capture.
- Voice input.
- Share-sheet integration where supported.
- Local notifications.
- Supported background tasks.
- Battery-conscious processing.
- Offline access.

The product must document OS restrictions and test on mid-range hardware.

## 12.4 Web

Proposed technology: Next.js PWA.

Capabilities:
- Installability where supported.
- Offline caching.
- IndexedDB or supported SQLite-WASM persistence.
- Export and import.
- Browser notification support where available.

The web product must handle storage quota errors and browser-specific limitations gracefully.

# 13. Security, privacy and trust

## 13.1 Security principles

- Least privilege.
- Local data ownership.
- Explicit cloud consent.
- Secure credential handling.
- Validated AI tools.
- Safe file processing.
- Dependency hygiene.
- Reproducible release process where practical.
- No unnecessary telemetry.

## 13.2 Credential handling

- Store provider credentials in platform-appropriate secure storage.
- Never store plaintext API keys in logs or ordinary database tables.
- Do not embed service secrets in public builds.
- Redact credentials from diagnostics and crash reports.

## 13.3 Cloud AI disclosure

Before sending data to a cloud provider, Tracker must respect the user's provider/privacy settings and disclose the selected provider and relevant data-sharing behaviour.

Where practical, send only the minimum context required for the requested operation. Do not upload the entire personal database or full conversation archive by default.

## 13.4 Threat model

Threats to address:
- Device loss or theft.
- Malicious dependency or update.
- Prompt injection in imported or retrieved content.
- Malicious documents and attachments.
- API key leakage.
- Database corruption.
- Sync compromise.
- Unauthorised tool invocation.
- Cross-origin browser attacks.
- Malicious extensions or integrations.
- Notification spoofing.

Imported emails, documents and external content are untrusted data, not instructions to the assistant.

## 13.5 Audit and undo

Consequential actions should record:
- Actor: user, system or AI.
- Source and intent where available.
- Affected record.
- Previous and new state where appropriate.
- Timestamp.
- Approval status.

Provide undo for reversible actions. Permanent deletion and external communications require clear confirmation.

## 13.6 Privacy controls

Users need controls for:
- AI provider and model.
- Cloud processing enablement.
- Memory inspection and deletion.
- Conversation retention.
- Data export.
- Backup and sync enablement.
- Device revocation.
- Diagnostics and telemetry.

Telemetry should be opt-in or strictly privacy-preserving and documented. Product analytics must not collect task titles, note content, conversation content or other personal record contents by default.

# 14. Monetisation and packaging

## 14.1 Business model

Tracker follows an open-source core plus optional paid services model.

The free application must provide a complete, useful local productivity experience. Subscription value comes from hosted infrastructure, convenience, managed services and optional higher-volume AI usage—not from withholding access to user-owned local data.

## 14.2 Tracker Community — free

Expected scope:
- Desktop and mobile application.
- Local database.
- Tasks and projects.
- Core calendar and scheduling.
- Priority engine.
- Goals and habits as released.
- Commitments and follow-ups.
- Local reminders.
- Local AI adapters where supported.
- Bring-your-own-key cloud AI.
- Personal memory and knowledge vault.
- Conversation history with default 100-thread retention.
- Data export, local backup and restore.
- Offline core functionality.
- Dark and light themes.

No mandatory subscription or cloud registration.

## 14.3 Tracker Plus — proposed subscription

Candidate paid value:
- Managed encrypted multi-device synchronisation.
- Hosted encrypted backup and version history.
- Managed integrations that incur operating costs.
- Remote access services where needed.
- Convenience features requiring hosted infrastructure.
- Priority support or support commitments.

Do not charge for basic local tasks, core scheduling, local reminders, local data access or data export.

## 14.4 Tracker AI — optional usage-based service

Candidate paid value:
- Hosted AI credits.
- Higher-volume model usage.
- Premium hosted models.
- Heavy document processing.
- Research and other metered workloads.

Local inference and bring-your-own-key remain available. Users must see provider, usage and cost information. Never create an undisclosed automatic AI charge.

## 14.5 Indicative pricing hypothesis

Initial research hypothesis for India:
- Tracker Community: free.
- Tracker Plus: test approximately ₹199–₹299 per month.
- Annual Plus: test approximately ₹1,999–₹2,999 per year.
- Hosted AI: usage-based or clearly defined credit bundles.

These are unvalidated experiments, not committed launch prices. Validate infrastructure costs, payment fees, support costs, willingness to pay, international pricing and tax requirements before launch.

## 14.6 Pricing guardrails

- No artificial limitation on local task volume solely to force an upgrade.
- No subscription required to export or delete personal data.
- No loss of core local functionality when a subscription expires.
- Clear distinction between free local capability and paid hosted service.
- No surprise overage billing.
- Publish retention and deletion policies for hosted services.

# 15. Open-source and licensing strategy

## 15.1 Licence direction

AGPL-3.0 is the selected direction for the Tracker application and core implementation, subject to legal review before the first public release.

AGPL permits commercial use subject to its terms; it is not a non-commercial licence and does not prevent all commercial forks.

## 15.2 Repository governance

- Public repository.
- Licence file and third-party notices.
- README and installation guide.
- CONTRIBUTING.md.
- CODE_OF_CONDUCT.md.
- SECURITY.md with private vulnerability reporting instructions.
- Issue and pull-request templates.
- Protected main branch.
- Required CI checks.
- Dependency and secret scanning.
- Versioned releases and changelog.

## 15.3 Contributions and future licensing

Decide whether to use a Developer Certificate of Origin or contributor agreement before accepting substantial contributions. Do not assume dual licensing will be straightforward after external contributors own copyrights in their contributions.

## 15.4 ADX OS boundary

Tracker is an independent product. Future ADX OS integration should use versioned API contracts, event schemas and explicit adapters.

Do not import Tracker's private application database into ADX OS. Do not make Tracker dependent on ADX OS.

Any proprietary ADX OS integration that communicates with or incorporates AGPL-covered code must receive legal review. Architectural separation reduces coupling but does not automatically settle licence obligations.

## 15.5 Brand diligence

“Tracker” is a common product name. Before public commercial launch, perform trademark, domain, package namespace and repository-name checks. If the name is not protectable or creates confusion, select a distinctive public brand before major marketing investment.

# 16. ADX OS integration boundary

Potential future integration capabilities:
- Import an authorised business assignment into personal tasks.
- Show approved business deadlines in personal FLOW.
- Create personal reminders for business commitments.
- Return approved progress updates to ADX OS.
- Expose versioned task, project and event contracts.

Rules:
1. Personal records remain private by default.
2. Explicit user authorisation is required for each integration scope.
3. Personal and business identities/permissions remain distinct.
4. No direct database sharing.
5. Use versioned API and event contracts.
6. Integration must be optional and revocable.
7. Do not mix business tenant data into the personal local profile without a clear ownership and security model.

# 17. Non-functional requirements

## 17.1 Performance

Initial engineering targets to validate on representative hardware:

| Metric | Target |
|---|---|
| Warm desktop launch | Under 2 seconds where hardware permits |
| Local task creation | Under 150 ms for a typical local operation |
| Local search | Under 300 ms for common indexed queries on reference datasets |
| Dashboard data readiness | Under 500 ms for local data on reference hardware |
| UI interaction | No blocking database or AI operation on the main thread |
| AI response | Measured separately by provider and hardware; show progress and allow cancellation |

Targets must be benchmarked on low- and mid-range devices and revised from evidence.

## 17.2 Reliability

- Transactions for related database updates.
- Idempotent background jobs where possible.
- Recovery after interruption.
- Reminder deduplication.
- Backup integrity checks.
- Migration tests.
- Graceful provider failure.
- No silent data loss.

## 17.3 Scalability

The first product is single-user-first. Design the local database and engines to handle large personal histories, but do not introduce multi-tenant infrastructure prematurely.

## 17.4 Portability

- Documented export formats.
- Stable identifiers.
- Backup restore across supported compatible versions.
- No dependence on a proprietary server for reading local data.

## 17.5 Accessibility and localisation

Target WCAG 2.2 AA design and test objectives. Support timezone-aware scheduling, local date and time formats, and future localisation. English is the initial language.

# 18. Testing and acceptance criteria

## 18.1 Functional acceptance tests

| ID | Test | Pass condition |
|---|---|---|
| AT-001 | Create a task while offline | Task persists and appears in NOW or Tasks |
| AT-002 | Restart application | Previously saved records remain available |
| AT-003 | Capture a clear natural-language task | Correct task proposal is created and shown |
| AT-004 | Capture ambiguous deadline | Tracker asks for clarification or leaves date unset |
| AT-005 | AI provider unavailable | Core productivity features remain usable |
| AT-006 | Schedule overlapping work | Conflict is detected and explained |
| AT-007 | Reschedule around fixed event | Fixed event remains unchanged |
| AT-008 | Replan proposal | User sees Plan Diff before consequential changes |
| AT-009 | Complete a task with pending reminder | Obsolete reminder is cancelled or invalidated |
| AT-010 | Repeated reminder processing | Duplicate logical notifications are prevented |
| AT-011 | Create a commitment | It appears in the Commitment Ledger and relevant surfaces |
| AT-012 | Follow-up becomes due | Follow-up appears for review |
| AT-013 | Reach conversation retention cap | Displayed retention policy is applied predictably |
| AT-014 | Export conversations | Selected threads are exported correctly |
| AT-015 | Create memory from conversation | Memory is inspectable and source-linked |
| AT-016 | Delete memory | Deleted memory is no longer returned by retrieval |
| AT-017 | Backup and restore | Records and attachments are recovered and verified |
| AT-018 | Low storage | User receives a clear warning and writes fail safely |
| AT-019 | Invalid AI tool call | Action is rejected before execution |
| AT-020 | Unapproved external action | Action is blocked pending approval |
| AT-021 | Cloud AI disabled | No cloud provider receives personal context |
| AT-022 | Credential diagnostics | API keys are not exposed in logs or exports |
| AT-023 | Malicious imported content | Content cannot execute application commands |
| AT-024 | Timezone change | Future event and recurrence behaviour remains correct |
| AT-025 | Sync disabled | No sync service is contacted for personal data |
| AT-026 | Sync conflict | Conflict is surfaced without silent loss |
| AT-027 | Device revoked | Revoked device cannot continue authorised sync |
| AT-028 | Fresh installation | User can begin local use without cloud registration |
| AT-029 | Theme and reduced motion | Both themes and reduced-motion preference work |
| AT-030 | Keyboard and screen reader | Core flows remain accessible |

## 18.2 UX acceptance tests

- A new user can capture a task without instructions.
- A returning user can identify the next action quickly.
- Common interactions do not require repeated category or priority selection.
- The user can complete a task from NOW without navigating through multiple screens.
- The user can recover an unfinished task using Keep, Move, Split or Drop.
- ATLAS has a non-graph alternative.
- The assistant shows what it will change before consequential execution.
- Notifications are useful and controllable rather than excessive.
- Mobile capture and task completion are comfortable one-handed where practical.

## 18.3 Release gate

A release cannot be called stable or production-ready while critical data-integrity, security, backup, migration or core workflow tests fail. Do not represent untested platform support as complete.

# 19. Delivery roadmap

## Phase 0 — Product and technical validation

- Confirm architecture and package boundaries.
- Prototype Signal Brutalism design system.
- Validate native storage drivers.
- Validate Tauri, React Native and shared-domain approach.
- Validate local notification capabilities.
- Validate one local and one cloud AI provider adapter.
- Establish repository governance and CI.

Exit: architecture decisions and risk spikes documented; baseline build succeeds.

## Phase 1 — Local core and desktop daily loop

- Database and migrations.
- Repositories and domain logic.
- Universal capture.
- Tasks and projects.
- NOW and FLOW foundations.
- Priority engine.
- Local backup/export/restore.

Exit: useful offline desktop application with persistent data.

## Phase 2 — Scheduling and accountability

- Deterministic scheduler.
- Time blocks and conflicts.
- Commitments and follow-ups.
- Local reminder engine.
- Recovery Loop.
- Plan Diff.

Exit: realistic daily planning and reliable supported local reminders.

## Phase 3 — Assistant and memory

- AI provider abstraction.
- Validated tool registry.
- Context and memory controls.
- Conversation retention.
- AI capture, planning and review.
- Privacy settings and cost visibility.

Exit: useful assistant with permission boundaries and no dependency for core operations.

## Phase 4 — Visual identity and mobile

- Final NOW, FLOW, ATLAS and ASSISTANT experiences.
- Focus Cocoon.
- Day Replay.
- Android application.
- Mobile notifications and share capture.
- Accessibility and reduced motion.

Exit: tested daily experience on desktop and Android.

## Phase 5 — Public open-source alpha

- Public documentation.
- AGPL-3.0 legal review.
- Security reporting process.
- Installation and update process.
- Community issue templates.
- Release builds and tests.

Exit: reproducible installation and documented known limitations.

## Phase 6 — Sync and paid services beta

- Optional encrypted sync protocol.
- Device management.
- Hosted backup.
- Billing and subscription entitlement service.
- AI usage metering.
- Subscription expiry and data portability handling.

Exit: paid services do not affect local core access; security and cost model validated.

## Phase 7 — iOS, web and ecosystem expansion

- iOS release validation.
- Web PWA and browser storage validation.
- Integration adapters.
- Optional ADX OS interoperability proof of concept.

Exit: platform support is tested and integration remains optional and permission-controlled.

# 20. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Scope becomes too large | Delayed release and poor quality | Protect four-space experience; stage features and platforms |
| Local notifications are restricted by OS | Missed reminders | Use supported native scheduling, permission diagnostics and recovery on resume |
| Cross-platform storage differs | Data loss or inconsistent behaviour | Platform adapters, shared contracts and separate platform tests |
| AI creates incorrect tasks or dates | Trust erosion | Preserve source text, validate structured output and ask when ambiguous |
| Cloud AI receives sensitive context | Privacy breach | Explicit settings, minimal context, provider visibility and cloud-off mode |
| Sync conflict causes overwrites | Personal data loss | Versioning, conflict detection and user-visible resolution |
| AGPL affects ADX OS integration design | Licensing risk | Maintain independent boundary and obtain legal review before proprietary integration |
| Hosted AI or sync becomes expensive | Unsustainable margins | Usage metering, cost limits and transparent paid tiers |
| Generic name cannot be protected | Branding and legal conflict | Trademark and domain diligence before public launch |
| UI novelty harms usability | Low retention | Usability testing, progressive disclosure and accessible alternatives |
| Local database corruption or device loss | Data loss | Simple backups, restore testing and user-visible backup health |

# 21. Decisions confirmed and decisions deferred

## Confirmed

- Product name: Tracker (working name subject to brand checks).
- Open-source direction: AGPL-3.0.
- Business model: free local-first core plus optional paid hosted services and usage-based AI.
- AI: hybrid local and cloud, controlled by user settings.
- Sync: optional and disabled by default.
- Native data: local SQLite.
- Conversation retention: default maximum of 100 recent threads under a visible retention policy.
- Product experience: NOW, FLOW, ATLAS and ASSISTANT.
- Design direction: Signal Brutalism.
- Initial audience: individuals and single-user workflows.
- Future ADX OS integration: optional, versioned and decoupled.

## Deferred for technical validation

- Exact native SQLite driver for each platform.
- Exact local inference runtime per desktop and mobile platform.
- Sync protocol and hosting provider.
- Final pricing and included AI credits.
- Exact release platform sequence after prototype testing.
- Trademark and domain selection.
- Whether any additional server-side components require separate repositories or licensing treatment.

# 22. Definition of done

A feature is complete only when:

1. User experience is implemented and accessible.
2. Domain rules are implemented independently of UI.
3. Persistent data model and migrations are complete.
4. Input validation and error handling are implemented.
5. Offline behaviour is tested where applicable.
6. Permissions and privacy boundaries are enforced.
7. Unit and integration tests pass.
8. Relevant end-to-end tests pass.
9. Documentation is updated.
10. The feature is verified on its target platform.

A working screen is not proof of a working feature. A mock integration is not a completed integration. A successful build is not proof of production readiness.

---

# Appendix A — Initial command/tool contract

The assistant should access application capabilities through a validated tool registry. Initial tool candidates:

- `create_task`
- `update_task`
- `complete_task`
- `create_project`
- `search_tasks`
- `search_notes`
- `get_calendar`
- `propose_schedule`
- `apply_schedule_proposal`
- `create_commitment`
- `create_followup`
- `search_memory`
- `prepare_daily_review`
- `prepare_weekly_review`
- `export_data`

Every tool needs a versioned schema, permission definition, validation, error contract and audit behaviour. The model must not decide its own permission level.

# Appendix B — Initial visual system checklist

- [ ] Obsidian dark theme.
- [ ] Bone light theme.
- [ ] Signal Lime action colour.
- [ ] Ultraviolet AI indicator.
- [ ] Alert Coral attention indicator.
- [ ] Display and UI typography pairing.
- [ ] Monospaced metadata style.
- [ ] Motion tokens and reduced-motion support.
- [ ] NOW desktop and mobile.
- [ ] FLOW desktop and mobile.
- [ ] ATLAS desktop and mobile.
- [ ] ASSISTANT desktop and mobile.
- [ ] Universal Command Surface.
- [ ] Focus Cocoon.
- [ ] Plan Diff.
- [ ] Recovery Loop.
- [ ] Empty, loading, offline, error and success states.
- [ ] Keyboard, screen-reader and contrast review.

# Appendix C — Product guardrails

1. Never make a user's own local data inaccessible because a subscription expired.
2. Never require cloud AI for core task, calendar or reminder functionality.
3. Never silently send personal context to cloud AI against user settings.
4. Never silently move fixed events or important deadlines.
5. Never silently discard conversations outside the stated retention policy.
6. Never allow AI to bypass permission checks.
7. Never claim background execution or notification delivery beyond platform capabilities.
8. Never present mocked data or untested integrations as production functionality.
9. Never couple Tracker's personal database directly to ADX OS.
10. Never confuse visual novelty with usability.

