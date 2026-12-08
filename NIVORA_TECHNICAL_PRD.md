# NIVORA — Technical Product Requirements Document (Technical PRD)

**Document Version:** 1.0  
**Source Product PRD:** [NIVORA_PRD.md](./NIVORA_PRD.md) (v1.0)  
**Architecture Style:** Modular Monolith (Next.js + Supabase + Deterministic Scheduling & AI Orchestration)  
**Initial Target:** Single-user production deployment, multi-tenant-ready from Day 1  
**Status:** Architecture & Engineering Specification  

---

## 1. Purpose & Scope Reconciliation

This Technical PRD translates the functional vision in `NIVORA_PRD.md` into an implementable system architecture, canonical database schema, API contract, AI (NOVA) safety/execution framework, and delivery plan.

### 1.1 Resolving Product PRD Scope Discrepancies
Reviewing `NIVORA_PRD.md` reveals a conflict between **Section 11 (MVP Scope) / Section 17 (Definition of MVP Success)** and **Section 16 (Product Roadmap)**:
- Section 11 & 17 require **Projects**, **Life Spaces**, **Basic Notes**, **Reminders**, and **NOVA (task creation + daily planning)** in the MVP.
- Section 16 places `Projects`, `Notes`, and `Life Spaces` in Phase 3 and `AI Intelligence` in Phase 4.

**Technical Resolution (Canonical Build Scope):**
- **Release 1 (MVP):** Auth & Profiles, Life Spaces, Dashboard, Task Management (with subtasks, recurrence, labels), Unified Calendar & Events (time-blocking, conflict detection), Reliable Reminders (In-App + Email/Web Push), Academic Management (Sessions, Semesters, Courses, Class Timetable, Assignments), Project Management (Projects, Milestones, Kanban/List), Basic Notes (linked to courses/projects/tasks), Settings/Preferences, and **NOVA Assistant v1** (Read + Recommend/Approve + low-risk Execute for NL task creation, daily planning, and smart rescheduling).
- **Release 2 (Personal OS Expansion):** Habits & Routines, Goals & Personal Development, Personal Information & Life Management (Important dates, subscriptions, contacts, checklists), Richer Knowledge Base (Notebooks, attachments), and Weekly Review automation.
- **Release 3 (Integrations & Optimization):** Two-way Google Calendar synchronization, Mobile PWA refinements, Advanced push notifications, and performance hardening.
- **Release 4 (Commercial Multi-User SaaS):** Public onboarding, workspace/billing infrastructure (Stripe), usage quotas/tiering for NOVA, and multi-user analytics.

---

## 2. System Architecture

### 2.1 High-Level Architecture (Modular Monolith)
NIVORA will be built as a **Modular Monolith** inside a single Next.js (App Router) TypeScript codebase backed by Supabase (PostgreSQL, Auth, Storage, Vault) and a durable background job runner.

```mermaid
flowchart TB
    subgraph Client["Client Layer (Browser / Responsive Web + PWA)"]
        UI["Next.js App Router UI (React, Tailwind, shadcn/ui)"]
        Cal["FullCalendar View"]
        State["Zustand (UI State) + Server State Cache"]
        SW["Service Worker (Web Push Receiver)"]
    end

    subgraph AppServer["Application Layer (Next.js Server on Vercel)"]
        API["REST API (/api/v1/*) & Server Actions"]
        Val["Zod Request/Schema Validation"]
        subgraph Modules["Domain Modules (src/modules/*)"]
            M_Core["Auth, Profiles, Spaces"]
            M_Tasks["Tasks, Recurrence, Projects"]
            M_Cal["Calendar & Conflict Engine"]
            M_Acad["Academics (Courses, Timetables, Assignments)"]
            M_Notes["Notes, Habits, Goals, Life Records"]
            M_NOVA["NOVA Orchestrator & Tool Registry"]
            M_Sync["GCal Sync Service"]
        end
    end

    subgraph Data["Data & Security Layer (Supabase)"]
        PG[("PostgreSQL + RLS")]
        Auth["Supabase Auth (JWT)"]
        Vault["Supabase Vault / Encrypted Secrets"]
        Storage["Supabase Storage (Attachments)"]
    end

    subgraph Async["Background Jobs & Workers"]
        Queue["Durable Job Queue (Inngest / Trigger.dev or pg_cron + Edge Functions)"]
    end

    subgraph External["External Services"]
        OpenAI["OpenAI API (Structured Tool Calling)"]
        GCal["Google Calendar API (Phase 3)"]
        Push["Web Push (VAPID) & Email (Resend)"]
    end

    UI --> API
    Cal --> API
    API --> Val --> Modules
    Modules --> PG
    API --> Auth
    M_Sync --> Vault
    M_Notes --> Storage
    M_NOVA --> OpenAI
    M_Sync --> GCal
    Queue --> Modules
    Queue --> Push
    Push --> SW
```

### 2.2 Technology Stack Decisions

| Layer | Choice | Engineering Rationale |
| :--- | :--- | :--- |
| **Framework** | Next.js 15+ (App Router), TypeScript (strict) | Unified frontend + server API/actions, SSR for fast dashboard loads, zero-config Vercel deployment. |
| **UI & Styling** | Tailwind CSS + `shadcn/ui` + Lucide icons | Dark-first token system (`class="dark"` default), accessible Radix primitives, rapid consistent UI. |
| **Calendar UI** | FullCalendar (`@fullcalendar/react`) | Native Day/Week/Month views, drag-and-drop, external event dragging (task-to-calendar time-blocking). |
| **Client State** | Zustand (ephemeral UI/drawer/filter state) + TanStack Query (or RSC + optimistic mutations) | Prevents mixing server-cached entities with local UI state (active view, NOVA drawer open/closed). |
| **Validation** | Zod | Shared validation schemas across forms, API boundaries, DB JSONB payloads, and NOVA tool arguments. |
| **Database & Auth** | Supabase PostgreSQL + Supabase Auth + RLS | Relational integrity for cross-linked entities (courses -> assignments -> tasks -> events), database-enforced tenant isolation via `auth.uid()`. |
| **Background Jobs** | **Trigger.dev or Inngest** (recommended over raw Vercel Cron) | Vercel serverless functions cannot hold long-lived timers. A durable queue guarantees minute-level reminder delivery, retries, backoff, and GCal sync jobs. |
| **Notifications** | Web Push (VAPID) + In-App Realtime/Polling + Transactional Email (Resend) | Ensures reminders deliver even when the app tab is closed. |
| **AI Provider** | Google Gemini API (`@google/genai`, default `gemini-2.5-flash` via `GEMINI_API_KEY`) | Fast structured outputs and native function calling with deterministic tool verification. |

### 2.3 Codebase Module Structure
Enforce strict module boundaries so domain logic lives in server services—never inside React components or raw API route handlers:

```text
src/
├── app/                      # Next.js App Router pages & /api/v1/* route handlers
├── components/               # Shared UI primitives (shadcn/ui), layout shell, NOVA drawer
├── lib/                      # DB client, auth helpers, encryption, logging, date/tz utils
└── modules/
    ├── spaces/               # life_spaces CRUD & defaults
    ├── tasks/                # tasks, subtasks, labels, recurrence expansion
    ├── calendar/             # events, unified calendar projection, conflict detection
    ├── academics/            # sessions, semesters, courses, class_sessions, assignments, exams
    ├── projects/             # projects, milestones, progress rollup
    ├── notes/                # notebooks, notes, polymorphic note_links, attachments
    ├── habits/               # (R2) habits, logs, streaks, routines
    ├── goals/                # (R2) goals, milestones, progress links
    ├── life-records/         # (R2) important_dates, subscriptions, contacts, checklists
    ├── notifications/        # reminders, delivery dispatcher, push subscriptions
    ├── ai-nova/              # orchestrator, context builder, tool definitions, proposals, undo
    └── integrations/gcal/    # (R3) OAuth, incremental sync, conflict handler
```

---

## 3. Authentication, Security & Multi-Tenancy Readiness

### 3.1 Identity & Row-Level Security (RLS)
Even during single-user personal deployment, **every domain table MUST contain a non-null `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`**.

- **RLS Enforcement:** Enable `ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY;` on every table.
- **Standard Policy Template:**
  ```sql
  CREATE POLICY "Users manage own records"
  ON public.tasks
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
  ```
- **Server Execution Rule:**
  - User-facing requests use the **user-scoped Supabase server client** (carrying the user's JWT/cookie), ensuring Postgres RLS enforces data isolation at the database layer.
  - Background workers (e.g., reminder dispatcher, GCal webhook handler) using `SUPABASE_SERVICE_ROLE_KEY` must explicitly scope every query by `user_id` and never expose the service role key to client bundles.

### 3.2 Secret & Token Protection
- OAuth `access_token` and `refresh_token` in `calendar_connections` must be encrypted at rest using **AES-256-GCM** with an application-level key (or stored in **Supabase Vault**), never stored in plaintext columns.
- OpenAI API keys and VAPID private keys stay strictly server-side.

### 3.3 Future SaaS Transition Path
- Introduce a `workspaces` / `workspace_members` abstraction only if collaborative/team features are added in Release 4; for individual SaaS accounts, `user_id`-scoped RLS already supports thousands of isolated users with zero schema rewrite.
- Add `subscription_tier` and `ai_usage_quotas` to `profiles` / `billing_accounts` in Release 4 without breaking existing tables.

---

## 4. Canonical Data Model & Database Schema

### 4.1 Solving the Anti-Duplication & Unified Calendar Problem
`NIVORA_PRD.md` states: *"Avoid storing duplicate copies of the same underlying commitment."* Below is the canonical ownership model:

1. **Assignments vs. Tasks:**
   - Every academic assignment has a 1:1 linked record in `tasks` (`assignments.task_id -> tasks.id`).
   - Status (`inbox`, `upcoming`, `in_progress`, `completed`, `cancelled`), priority, deadline (`due_at`), subtasks, and reminders live **once** on `tasks`.
   - `assignments` stores academic metadata (`course_id`, `weight_percent`, `grade`, `submission_url`, `instructions`).
   - Deleting/completing the assignment updates the canonical task; no duplicate task copy exists.
2. **Time-Blocking Tasks onto the Calendar:**
   - Scheduling a task for a specific work block creates a record in `events` with `task_id` FK and `source_type = 'time_block'`.
   - The task retains its `due_at` (deadline) and `estimated_minutes`, while the `events` row represents the actual calendar slot(s) (supporting multiple work blocks for a single large task!).
3. **Class Timetable Projection:**
   - `class_sessions` stores the recurring weekly rule (course, day of week, start/end local time, venue, semester bounds).
   - The Unified Calendar Query dynamically projects `class_sessions` occurrences for the requested date range (or materializes exceptions when a specific lecture is cancelled/moved via `event_exceptions`), avoiding stale duplicate event rows.
4. **External Calendar Sync (Google Calendar):**
   - Internal NIVORA entities remain canonical. `calendar_sync_records` maps `(entity_type, entity_id)` <-> `(external_calendar_id, external_event_id, etag, last_synced_at)`.

### 4.2 Entity Relationship Diagram

```mermaid
erDiagram
    profiles ||--o{ life_spaces : owns
    profiles ||--o{ tasks : owns
    profiles ||--o{ events : owns
    profiles ||--o{ projects : owns
    profiles ||--o{ academic_sessions : owns
    profiles ||--o{ notes : owns
    profiles ||--o{ ai_conversations : owns

    life_spaces ||--o{ tasks : categorizes
    life_spaces ||--o{ projects : categorizes
    life_spaces ||--o{ events : categorizes

    projects ||--o{ milestones : has
    projects ||--o{ tasks : contains
    milestones ||--o{ tasks : groups

    academic_sessions ||--o{ semesters : contains
    semesters ||--o{ courses : contains
    courses ||--o{ class_sessions : schedules
    courses ||--o{ assignments : has
    courses ||--o{ examinations : has
    assignments ||--|| tasks : "links 1:1"

    tasks ||--o{ subtasks : breaks_down
    tasks ||--o{ events : "time_blocked_as"
    tasks ||--o{ reminders : triggers
    events ||--o{ reminders : triggers

    ai_conversations ||--o{ ai_messages : contains
    ai_conversations ||--o{ ai_proposals : generates
    ai_proposals ||--o{ ai_actions : executes
```

### 4.3 Core Database Tables (PostgreSQL)

All tables include `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, `user_id UUID NOT NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.

#### A. Identity, Preferences & Life Spaces
| Table | Key Columns & Types | Notes / Constraints |
| :--- | :--- | :--- |
| `profiles` | `id` (PK, FK `auth.users.id`), `full_name` TEXT, `avatar_url` TEXT, `timezone` TEXT (IANA, e.g. `'Africa/Lagos'`), `onboarding_completed` BOOL | Created via DB trigger on `auth.users` insert. |
| `user_preferences` | `user_id` (UNIQUE), `theme` TEXT (`'dark'`), `week_starts_on` INT (0-6), `work_day_start` TIME, `work_day_end` TIME, `default_reminder_minutes` INT, `nova_mode` TEXT (`'assistant'` \| `'manual'`), `nova_auto_create_simple_tasks` BOOL, `nova_auto_reschedule` BOOL, `quiet_hours_start` TIME, `quiet_hours_end` TIME | Controls NOVA autonomy and scheduling constraints. |
| `life_spaces` | `user_id`, `name` TEXT, `slug` TEXT, `color_hex` TEXT, `icon` TEXT, `is_default` BOOL, `sort_order` INT | Seeded defaults: Academic, Personal, Career/Professional, Health & Spiritual. |

#### B. Tasks, Labels & Reminders (MVP)
| Table | Key Columns & Types | Notes / Constraints |
| :--- | :--- | :--- |
| `tasks` | `user_id`, `space_id` FK, `project_id` FK (nullable), `milestone_id` FK (nullable), `title` TEXT, `description` TEXT, `status` ENUM (`inbox`, `upcoming`, `in_progress`, `completed`, `cancelled`), `priority` ENUM (`low`, `medium`, `high`, `urgent`), `start_date` DATE, `due_at` TIMESTAMPTZ, `estimated_minutes` INT, `recurrence_rule` TEXT (RFC 5545 RRULE), `recurrence_parent_id` FK `tasks.id`, `completed_at` TIMESTAMPTZ, `archived_at` TIMESTAMPTZ | Indexes on `(user_id, status, due_at)` and `(user_id, project_id)`. |
| `subtasks` | `user_id`, `task_id` FK `tasks.id` ON DELETE CASCADE, `title` TEXT, `is_completed` BOOL, `sort_order` INT | Lightweight checklist items inside a task. |
| `labels` | `user_id`, `name` TEXT, `color_hex` TEXT | `UNIQUE (user_id, name)`. |
| `task_labels` | `user_id`, `task_id` FK, `label_id` FK | Composite PK `(task_id, label_id)`. |
| `reminders` | `user_id`, `target_type` ENUM (`task`, `event`, `assignment`, `exam`), `target_id` UUID, `remind_at` TIMESTAMPTZ, `channel` ENUM (`in_app`, `web_push`, `email`), `status` ENUM (`pending`, `queued`, `sent`, `dismissed`, `failed`), `idempotency_key` TEXT UNIQUE, `sent_at` TIMESTAMPTZ | Partial index on `(status, remind_at) WHERE status = 'pending'`. |
| `push_subscriptions` | `user_id`, `endpoint` TEXT, `p256dh` TEXT, `auth_secret` TEXT, `user_agent` TEXT | Stores browser Web Push subscriptions. |

#### C. Calendar & Events (MVP)
| Table | Key Columns & Types | Notes / Constraints |
| :--- | :--- | :--- |
| `events` | `user_id`, `space_id` FK, `task_id` FK (nullable), `title` TEXT, `description` TEXT, `category` ENUM (`academic`, `personal`, `professional`, `meetings`, `projects`, `health_fitness`, `spiritual`), `start_at` TIMESTAMPTZ, `end_at` TIMESTAMPTZ, `is_all_day` BOOL, `timezone` TEXT, `location` TEXT, `recurrence_rule` TEXT (RRULE), `source_type` ENUM (`manual`, `time_block`, `gcal_external`), `is_busy` BOOL DEFAULT true | `CHECK (end_at > start_at)`. Indexed with GiST / B-tree on `(user_id, start_at, end_at)`. |
| `event_exceptions` | `user_id`, `source_type` ENUM (`event`, `class_session`), `source_id` UUID, `original_start_at` TIMESTAMPTZ, `exception_type` ENUM (`cancelled`, `modified`), `override_start_at` TIMESTAMPTZ, `override_end_at` TIMESTAMPTZ, `override_location` TEXT, `override_title` TEXT | Supports editing/cancelling a single occurrence of a recurring lecture or event. |

#### D. Academic Management (MVP)
| Table | Key Columns & Types | Notes / Constraints |
| :--- | :--- | :--- |
| `academic_sessions` | `user_id`, `name` TEXT (e.g., `"2026/2027"`), `is_current` BOOL | Top-level academic year container. |
| `semesters` | `user_id`, `session_id` FK, `name` TEXT (e.g., `"First Semester"`), `start_date` DATE, `end_date` DATE, `is_current` BOOL | Bounds lecture recurrence projection. |
| `courses` | `user_id`, `semester_id` FK, `space_id` FK, `code` TEXT (e.g., `"BME 303"`), `title` TEXT, `description` TEXT, `lecturer_name` TEXT, `lecturer_contact` TEXT, `credit_units` INT, `color_hex` TEXT | `UNIQUE (user_id, semester_id, code)`. |
| `class_sessions` | `user_id`, `course_id` FK, `day_of_week` SMALLINT (0-6), `start_time` TIME, `end_time` TIME, `venue` TEXT, `session_type` ENUM (`lecture`, `lab`, `tutorial`) | Projected onto Unified Calendar using semester dates + user timezone. |
| `assignments` | `user_id`, `course_id` FK, `task_id` FK UNIQUE `tasks.id` ON DELETE CASCADE, `weight_percent` NUMERIC(5,2), `grade` TEXT, `max_score` NUMERIC, `achieved_score` NUMERIC | Canonical status & deadline live on linked `tasks` row. |
| `examinations` | `user_id`, `course_id` FK, `event_id` FK (nullable), `title` TEXT, `exam_date` TIMESTAMPTZ, `duration_minutes` INT, `venue` TEXT, `seat_info` TEXT, `syllabus_notes` TEXT | Automatically surfaces on Unified Calendar & Dashboard countdowns. |
| `learning_resources` | `user_id`, `course_id` FK, `title` TEXT, `resource_type` ENUM (`link`, `file`, `video`, `textbook`), `url` TEXT, `storage_path` TEXT | Course workspace resources. |

#### E. Projects & Notes (MVP)
| Table | Key Columns & Types | Notes / Constraints |
| :--- | :--- | :--- |
| `projects` | `user_id`, `space_id` FK, `title` TEXT, `description` TEXT, `status` ENUM (`active`, `on_hold`, `completed`, `archived`), `due_date` DATE, `color_hex` TEXT | Progress % computed dynamically from linked `tasks` & `milestones`. |
| `milestones` | `user_id`, `project_id` FK (nullable), `goal_id` FK (nullable), `title` TEXT, `due_date` DATE, `is_completed` BOOL, `sort_order` INT | Shared milestone structure for Projects (MVP) and Goals (Release 2). |
| `notebooks` | `user_id`, `space_id` FK, `name` TEXT, `description` TEXT | Organizes general notes. |
| `notes` | `user_id`, `notebook_id` FK (nullable), `title` TEXT, `content_markdown` TEXT, `note_type` ENUM (`quick`, `lecture`, `meeting`, `idea`, `project`), `is_archived` BOOL, `search_vector` TSVECTOR | GIN index on `search_vector` for fast full-text search. |
| `note_links` | `user_id`, `note_id` FK, `target_type` ENUM (`task`, `course`, `project`, `event`), `target_id` UUID | Allows one note to link cleanly to a course, project, or task. |
| `attachments` | `user_id`, `target_type` ENUM (`note`, `project`, `task`, `course`), `target_id` UUID, `file_name` TEXT, `mime_type` TEXT, `size_bytes` BIGINT, `storage_path` TEXT | Files stored in private Supabase Storage bucket with RLS. |

#### F. AI Assistant — NOVA (MVP)
| Table | Key Columns & Types | Notes / Constraints |
| :--- | :--- | :--- |
| `ai_conversations` | `user_id`, `title` TEXT, `context_scope` JSONB, `last_message_at` TIMESTAMPTZ | Stores chat sessions (Sidebar drawer & dedicated workspace). |
| `ai_messages` | `user_id`, `conversation_id` FK, `role` ENUM (`user`, `assistant`, `tool`), `content` TEXT, `tool_calls` JSONB, `token_usage` JSONB | Full conversation history for auditability & continuity. |
| `ai_proposals` | `user_id`, `conversation_id` FK, `proposal_type` ENUM (`daily_plan`, `reschedule`, `project_breakdown`, `bulk_mutation`), `summary` TEXT, `operations` JSONB, `conflict_report` JSONB, `status` ENUM (`pending`, `approved`, `rejected`, `partially_applied`, `expired`), `expires_at` TIMESTAMPTZ | Holds staged recommendations waiting for user approval. |
| `ai_actions` | `user_id`, `conversation_id` FK, `proposal_id` FK (nullable), `action_type` TEXT, `target_table` TEXT, `target_id` UUID, `before_state` JSONB, `after_state` JSONB, `permission_level` ENUM (`read`, `recommend`, `execute`), `is_reverted` BOOL DEFAULT false, `reverted_at` TIMESTAMPTZ | Immutable audit log + 1-click Undo snapshot store. |

#### G. Personal OS Expansion & External Sync (Release 2 & 3)
- **Habits & Routines (R2):** `habits` (`frequency_type`, `target_days`, `routine_slot` [`morning`, `evening`, `anytime`]), `habit_logs` (`habit_id`, `log_date`, `completed`), `routines`, `routine_items`.
- **Goals (R2):** `goals` (`horizon` [`short_term`, `long_term`], `target_date`, `status`), `goal_links` (`goal_id`, `target_type` [`project`, `task`, `habit`], `target_id`).
- **Life Records (R2):** `important_dates` (`title`, `event_date`, `recur_annually`, `category`), `subscriptions` (`name`, `amount`, `currency`, `billing_cycle`, `next_renewal_date`), `contacts` (`name`, `relationship`, `email`, `phone`, `notes`), `personal_checklists` + `checklist_items`.
- **Google Calendar Integration (R3):** `calendar_connections` (`provider`, `account_email`, `encrypted_access_token`, `encrypted_refresh_token`, `token_expires_at`, `sync_enabled`), `calendar_sync_records` (`connection_id`, `local_entity_type`, `local_entity_id`, `external_calendar_id`, `external_event_id`, `sync_token`, `etag`, `sync_status`, `last_synced_at`).

---

## 5. Core Domain Engines & Technical Workflows

### 5.1 Unified Calendar & Conflict Detection Engine
The Calendar Engine exposes `getUnifiedCalendarRange(userId, startAt, endAt, timezone)`:
1. **Fetch & Expand:**
   - Queries fixed `events` in `[startAt, endAt]` plus recurring `events` expanded via `rrule` library, applying `event_exceptions`.
   - Queries active `semesters` overlapping `[startAt, endAt]`, fetches `class_sessions`, projects weekly occurrences into UTC intervals in the semester's/user's timezone, and applies `event_exceptions`.
   - Queries `examinations` in `[startAt, endAt]`.
   - Queries `tasks` with `due_at` in `[startAt, endAt]` (returned as deadline markers, not blocking time unless time-blocked in `events`).
2. **Deterministic Conflict Detection (`detectConflicts`):**
   - Never delegated to the LLM.
   - Given a proposed `[start, end]` interval (or batch of proposed blocks), runs an $O(N \log N)$ sweep-line overlap check against all `is_busy = true` events, projected `class_sessions`, and `examinations`.
   - Returns exact colliding item IDs, titles, and overlap minutes.

### 5.2 Recurrence & Rescheduling Engine
- **Recurrence Standard:** All recurring tasks and events store RFC 5545 `RRULE` strings (e.g., `FREQ=WEEKLY;BYDAY=MO,WE,FR`).
- **Task Completion Behavior:** When a recurring task is marked `completed`, the service computes the next occurrence from the `RRULE` and atomically creates the next `tasks` row (linking `recurrence_parent_id`), preserving history on the completed instance.
- **Smart Rescheduling Rules:**
  - Candidate pool: tasks with `status IN ('upcoming', 'in_progress')` and `due_at < now()` (or incomplete tasks from yesterday).
  - Available slots: `[work_day_start, work_day_end]` minus busy blocks minus configurable buffer (default 10 min).
  - Prioritization sort: `urgent > high > medium > low`, then earliest `due_at`, then `estimated_minutes`.

### 5.3 Reliable Reminder & Notification Pipeline
- **Scheduling:** Whenever a task (`due_at`), event (`start_at`), or exam is created/updated with reminder offsets (e.g., `-15m`, `-1h`, `-1d`), the domain service upserts rows into `reminders` with deterministic `idempotency_key` (`{target_type}:{target_id}:{offset}`).
- **Dispatch Worker:**
  - A background job runs every 60 seconds (or scheduled delayed jobs via Trigger.dev/Inngest) querying `reminders WHERE status = 'pending' AND remind_at <= now() + interval '1 minute' FOR UPDATE SKIP LOCKED`.
  - Respects `user_preferences.quiet_hours` unless priority is `urgent` or reminder is for an `event` starting within 1 hour.
  - Delivers via configured channel (`in_app` toast/bell, `web_push` via Web Push API, `email` via Resend), updates `status = 'sent'`, and retries transient failures with exponential backoff (up to 3 attempts).

### 5.4 Google Calendar Sync Strategy (Release 3)
- **Canonical Rule:** NIVORA works 100% offline/disconnected from Google Calendar.
- **Inbound Sync:** Uses Google Calendar `events.list` with `syncToken` + Google Push Notifications (`watch` webhook) into `/api/v1/webhooks/gcal`. External events are written with `source_type = 'gcal_external'` (read-only or clearly badged).
- **Outbound Sync:** NIVORA `events` and `class_sessions` optionally push to a dedicated `"NIVORA"` secondary Google Calendar (prevents polluting the user's primary calendar and simplifies loop prevention via `extendedProperties.private.nivoraId`).
- **Conflict Policy:** If an event is modified on both sides between syncs, compare `updated_at` vs Google `updated`; if ambiguous on a user-owned NIVORA event, flag a sync conflict banner rather than silently overwriting user data.

---

## 6. AI Assistant (NOVA) Technical Specification

### 6.1 Architectural Principle: Grounded, Deterministic, Reversible
Per `NIVORA_PRD.md` Section 6, 8, and 18:
- NOVA must **never invent** tasks, events, or deadlines.
- NOVA must **never compute schedules or free/busy overlap in LLM prose alone**—it must invoke deterministic backend tools.
- Every state-changing AI action is logged to `ai_actions` with `before_state` and `after_state`.

### 6.2 Execution Pipeline
1. **Context Assembly (Bounded Token Budget):**
   - On each turn, server-side Context Builder injects a compact JSON snapshot (~1,500–2,500 tokens): current local date/time + IANA timezone, user's `life_spaces`, active `courses` (codes + IDs), today's busy blocks, overdue/today tasks count, and `user_preferences.nova_mode`.
   - Deep history or full notes are retrieved on demand via Read tools—never stuffed unconditionally into the system prompt.
2. **Permission & Policy Gate:**
   - **Tier 1 — Read Tools** (auto-run): `search_tasks`, `get_calendar_range`, `get_free_slots`, `list_courses`, `list_projects`, `search_notes`, `get_weekly_summary`.
   - **Tier 2 — Propose / Recommend Tools** (always staged as `ai_proposals`, requires explicit user click "Approve" or "Approve Selected"): `propose_daily_plan`, `propose_reschedule`, `propose_project_breakdown`, `propose_bulk_update`.
   - **Tier 3 — Direct Execute Tools** (logged to `ai_actions` with Undo): `create_task`, `create_event`, `complete_task`.
     - *Gate Rule:* `create_task` executes immediately **only if** `user_preferences.nova_auto_create_simple_tasks === true` AND there are no conflicts; otherwise it stages an `ai_proposal` card in the chat UI. Destructive actions (`delete_*`, moving >1 existing event) **always** require explicit confirmation.
3. **Approval & Undo Mechanics:**
   - Approving an `ai_proposal` executes inside a PostgreSQL transaction: re-runs `detectConflicts` (in case the calendar changed while pending), applies mutations, writes `ai_actions` rows (`before_state`, `after_state`), and marks `ai_proposals.status = 'approved'`.
   - **Undo (`POST /api/v1/ai/actions/:id/revert`):** Restores `before_state` (or soft-deletes newly created records) if `is_reverted = false`.

### 6.3 Prompt Injection & Failure Resilience
- Untrusted text from external synced Google Calendar event descriptions or pasted note snippets is wrapped in explicit data delimiters and stripped of role directives before entering NOVA's context.
- If OpenAI returns 429/5xx or times out (>15s), NOVA gracefully informs the user and all manual UI features remain 100% functional.

---

## 7. API & Frontend Specification

### 7.1 API Conventions
- **Base Path:** `/api/v1/...` (Next.js App Router Route Handlers) + React Server Components for initial page reads.
- **Validation & Errors:** Every endpoint validates input with Zod and returns a standardized envelope:
  ```json
  {
    "ok": false,
    "error": {
      "code": "CONFLICT_DETECTED",
      "message": "Proposed time block overlaps with BME 303 Lecture.",
      "details": { "conflictingEventIds": ["..."] }
    }
  }
  ```

### 7.2 Core Endpoint Groups (MVP)
- **Dashboard:** `GET /api/v1/dashboard/today` (single aggregated payload: greeting context, today's tasks, overdue tasks, today's unified schedule, completion metrics, upcoming deadlines, latest NOVA brief).
- **Tasks:** `GET/POST /api/v1/tasks`, `PATCH/DELETE /api/v1/tasks/:id`, `POST /api/v1/tasks/:id/complete`, `POST /api/v1/tasks/:id/subtasks`.
- **Calendar:** `GET /api/v1/calendar/unified?start=...&end=...`, `POST/PATCH/DELETE /api/v1/events`, `POST /api/v1/calendar/check-conflicts`, `POST /api/v1/tasks/:id/time-block`.
- **Academics:** `CRUD /api/v1/academics/sessions`, `/semesters`, `/courses`, `/courses/:id/timetable`, `/courses/:id/assignments`, `/courses/:id/exams`.
- **Projects & Notes:** `CRUD /api/v1/projects`, `/projects/:id/milestones`, `CRUD /api/v1/notes` (with `?q=` full-text search).
- **Reminders & Push:** `POST /api/v1/notifications/push-subscribe`, `GET /api/v1/notifications/inbox`, `POST /api/v1/reminders/:id/dismiss`.
- **NOVA AI:** `POST /api/v1/ai/chat` (streaming SSE), `GET /api/v1/ai/conversations`, `POST /api/v1/ai/proposals/:id/approve`, `POST /api/v1/ai/proposals/:id/reject`, `POST /api/v1/ai/actions/:id/revert`.

### 7.3 Frontend UX & Design System Requirements
- **Theme:** Dark by default (`#09090B` / zinc-950 surface hierarchy, crisp 1px borders, high-contrast semantic space badges, optional light mode toggle in Settings).
- **Global Quick Capture (`Cmd/Ctrl + K`):** Instant modal to create a task, event, or quick note, or send a one-line command directly to NOVA from anywhere in the app.
- **Dual NOVA Surface:**
  1. Persistent collapsible right-hand drawer (accessible on Dashboard, Calendar, Course Workspace, Projects).
  2. Dedicated `/assistant` full-page workspace for planning sessions, weekly reviews, and inspecting `ai_actions` audit history.
- **Responsive Breakpoints:** Desktop (`>=1280px`: sidebar + main + optional NOVA drawer), Tablet (`768px–1279px`: collapsible nav), Mobile (`<768px`: bottom tab bar for Today / Tasks / Calendar / NOVA / More).

---

## 8. Non-Functional Requirements, Testing & Observability

### 8.1 Performance & Reliability Targets
| Metric | Target |
| :--- | :--- |
| Dashboard SSR / Initial Interactive Load | `< 1.5s` p95 |
| Standard CRUD API Latency | `< 200ms` p95 |
| Unified Calendar Range Query (30-day month) | `< 300ms` p95 |
| NOVA First-Token Streaming Latency | `< 1.5s` p95 |
| Reminder Delivery Tolerance | Within `±60s` of `remind_at`; `>= 99.5%` delivery success |
| Database Backup & Recovery | Supabase Automated Daily Backups + Point-in-Time Recovery (PITR) |

### 8.2 Verification & Testing Strategy
1. **Unit Tests (Vitest):**
   - `RRULE` recurrence expansion & DST boundary tests.
   - `detectConflicts` overlap edge cases (adjacent blocks, all-day events, cancelled `event_exceptions`).
   - Smart rescheduling slot-packing algorithm.
2. **Database & API Integration Tests:**
   - Automated **RLS isolation tests** verifying User B cannot read/mutate User A's tasks, notes, courses, or `ai_proposals`.
   - Transaction rollback tests for `ai_proposals` approval + `ai_actions` revert.
3. **AI Evaluation Suite (Prompt/Tool Evals):**
   - Golden test cases covering Journeys B, C, D and Section 7 examples (`"Remind me to complete my BME 303 assignment on Wednesday by 5 PM"` -> verifies correct course resolution, UTC conversion, and no hallucinated dates).
4. **End-to-End Tests (Playwright):**
   - Journey A (Add semester + course + lecture timetable -> verify visible on unified calendar).
   - Journey B (Ask NOVA to plan day -> review proposal card -> approve -> verify time-blocks appear on FullCalendar).
   - Journey C (Create assignment -> verify single canonical task appears in Tasks + Calendar).

### 8.3 Observability & Metrics Instrumentation
Emit structured JSON logs and product telemetry events aligned with `NIVORA_PRD.md` Section 15:
- `task.created`, `task.completed` (with `on_time: boolean`)
- `calendar.conflict_detected`
- `ai.proposal_created`, `ai.proposal_approved`, `ai.proposal_rejected`, `ai.action_reverted`, plus token cost & latency
- `reminder.dispatched` / `reminder.failed`
- `gcal.sync_completed` / `gcal.sync_failed` (Release 3)

---

## 9. Phased Engineering Delivery Plan

| Phase | Engineering Scope | Exit Criteria |
| :--- | :--- | :--- |
| **Phase 1: Foundation** | Next.js + Tailwind/shadcn dark design system, Supabase schema & RLS migrations, Auth, `profiles`, `user_preferences`, `life_spaces`, App Shell + `Cmd+K` shell. | Authenticated user lands on dark shell; RLS isolation tests pass; CI lint/typecheck/unit tests green. |
| **Phase 2: Core Productivity & Academics** | Tasks (subtasks, labels, recurrence), Unified Calendar (FullCalendar + time-blocking + conflict engine), Reminders pipeline (In-App + Web Push/Email), Academic module (Sessions, Semesters, Courses, Timetable projection, Assignments, Exams), Dashboard Command Center. | Journeys A & C work end-to-end; reminders fire reliably within 60s; zero duplicate task/assignment records. |
| **Phase 3: Projects & Knowledge** | Projects, Milestones, Kanban + List views, Course/Project-linked Notes (Markdown + full-text search + attachments). | MVP non-AI experience 100% usable standalone. |
| **Phase 4: NOVA AI Assistant** | NOVA Orchestrator, Context Builder, Read/Propose/Execute tools, Approval UI cards, `ai_actions` audit log + Undo, Daily Plan & Smart Rescheduling flows. | Journeys B & D pass; AI eval suite passes with 0 fabricated entities; undo cleanly reverses approved plans. |
| **Phase 5: Personal OS Expansion (R2)** | Habits & Routines (streaks/history), Goals & Milestones, Personal Info (important dates, subscriptions, contacts, checklists), Weekly Review generator. | Habits, Goals, and Life Records integrated into Dashboard & NOVA context. |
| **Phase 6: Integrations & SaaS Readiness (R3–R4)** | Two-way Google Calendar sync (`syncToken` + webhooks), mobile PWA polish, load/security audit, multi-user onboarding & billing hooks. | Sync error rate `< 1%`; multi-tenant security review passed. |
