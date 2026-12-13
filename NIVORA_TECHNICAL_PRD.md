# NIVORA — Technical Product Requirements Document (Technical PRD)

**Document Version:** 2.0 (as-built)  
**Last Updated:** 13 December 2026  
**Source Product PRD:** [NIVORA_PRD.md](./NIVORA_PRD.md) (v2.0)  
**Architecture Style:** Modular Monolith (Next.js + Supabase + Deterministic Scheduling & AI Orchestration)  
**Initial Target:** Single-user production deployment, multi-tenant-ready from Day 1  
**Status:** Implemented — engineering reference and launch checklist  

---

## 1. Purpose & Scope Reconciliation

This Technical PRD translates the functional vision in `NIVORA_PRD.md` into an implementable system architecture, canonical database schema, API contract, AI (NOVA) safety/execution framework, and delivery plan.

### 1.1 Resolving Product PRD Scope Discrepancies
The original discrepancy between **Section 11 (MVP Scope) / Section 17 (Definition of MVP Success)** and **Section 16 (Product Roadmap)** is resolved by the as-built product. Release 1 shipped everything the earlier document listed as MVP, plus Community, the PDF Study Library, activity tracking and Google Calendar sync. Habits, Goals and Personal Records remain deferred.

**Current build state:**
- **Release 1 (shipped):** Auth & Profiles, Life Spaces, Dashboard, Tasks (subtasks, recurrence, labels, list/board), Unified Calendar (time-blocking, conflict detection), Reminders (in-app + email + Web Push + background cron), Academics (sessions, semesters, courses, timetable, assignments, exams), Projects (board/list, milestones), Notes (search, links, attachments), PDF Study Library, Daily Activity tracking, Community (friends, groups, direct chat, calls, class rooms, materials), Settings/Preferences, Google Calendar two-way sync, and **NOVA Assistant** (read, propose, approve, direct low-risk execute, undo).
- **Release 2 (deferred):** Habits & Routines, Goals, Personal Information & Life Management, richer knowledge base, weekly review automation.
- **Release 3 (partially shipped):** Google Calendar two-way sync is implemented; PWA polish and advanced push remain hardening work.
- **Release 4 (future):** Public onboarding, billing infrastructure, usage tiers and multi-user analytics. No payments exist in the app today.

**Launch state:** code, schema and hardening are complete in the repository; the live database migrations, two-account RLS test and external credentials are still outstanding.

---

## 2. System Architecture

### 2.1 High-Level Architecture (Modular Monolith)
NIVORA is built as a **Modular Monolith** inside a single Next.js (App Router) TypeScript codebase backed by Supabase (PostgreSQL, Auth, Storage) plus scheduled Vercel cron for background reminders. OAuth tokens are encrypted at the application layer, not stored in Supabase Vault.

```mermaid
flowchart TB
    subgraph Client["Client Layer (Browser / Responsive Web + PWA)"]
        UI["Next.js App Router UI (React, Tailwind)"]
        Cal["FullCalendar View"]
        State["Zustand (UI State)"]
        SW["Service Worker (Web Push Receiver)"]
    end

    subgraph AppServer["Application Layer (Next.js Server on Vercel)"]
        API["REST API (/api/v1/*) & Server Actions"]
        Val["Zod Request/Schema Validation"]
        subgraph Modules["Domain Modules (src/modules/*)"]
            M_Core["Auth, Profiles, Spaces, Activity"]
            M_Tasks["Tasks, Recurrence, Projects"]
            M_Cal["Calendar & Conflict Engine"]
            M_Acad["Academics, Study Library, Notes"]
            M_Com["Community, Chat & Calls"]
            M_NOVA["NOVA Orchestrator & Tool Registry"]
            M_Sync["GCal Sync Service"]
        end
    end

    subgraph Data["Data & Security Layer (Supabase)"]
        PG[("PostgreSQL + RLS")]
        Auth["Supabase Auth (JWT)"]
        Vault["AES-256-GCM Encrypted OAuth Tokens"]
        Storage["Supabase Storage (Attachments)"]
    end

    subgraph Async["Background Jobs"]
        Queue["Vercel Cron → /api/v1/notifications/dispatch"]
    end

    subgraph External["External Services"]
        Gemini["Google Gemini API (Structured Tool Calling)"]
        GCal["Google Calendar API (Two-Way Sync)"]
        Push["Web Push (VAPID) & Email (Resend)"]
        Live["Supabase Realtime (Private Call Topics)"]
    end

    UI --> API
    Cal --> API
    API --> Val --> Modules
    Modules --> PG
    API --> Auth
    M_Sync --> Vault
    M_Acad --> Storage
    M_NOVA --> Gemini
    M_Sync --> GCal
    M_Com --> Live
    Queue --> Modules
    Queue --> Push
    Push --> SW
```

### 2.2 Technology Stack Decisions

| Layer | Choice | Engineering Rationale |
| :--- | :--- | :--- |
| **Framework** | Next.js 15+ (App Router), TypeScript (strict) | Unified frontend + server API/actions, SSR for fast dashboard loads, zero-config Vercel deployment. |
| **UI & Styling** | Tailwind CSS 4 + local UI primitives + Lucide icons | Dark-first token system (`class="dark"` default), small accessible component surface, no heavyweight UI dependency. |
| **Calendar UI** | FullCalendar (`@fullcalendar/react`) | Native Day/Week/Month views, drag-and-drop, task-to-calendar time-blocking. |
| **Client State** | Zustand for ephemeral UI state; server data fetched through `/api/v1/*` and React Server Components | Keeps server entities out of global UI stores; no extra query library is bundled. |
| **Validation** | Zod 4 | Shared validation schemas across forms, API boundaries, DB JSONB payloads, and NOVA tool arguments. |
| **Database & Auth** | Supabase PostgreSQL + Supabase Auth + RLS | Relational integrity for cross-linked entities, database-enforced tenant isolation via `auth.uid()`. |
| **Background Jobs** | Vercel Cron + secret-protected Next.js worker (`GET /api/v1/notifications/dispatch`) | The worker runs on a schedule without a browser session, verifies `CRON_SECRET` in constant time, and uses the server-only service-role client scoped by `user_id`. A platform with a higher cron frequency can call the same endpoint. |
| **Notifications** | Web Push (VAPID) + In-App Realtime/Polling + Transactional Email (Resend) | Ensures reminders deliver even when the app tab is closed. |
| **AI Provider** | Google Gemini API (`@google/genai`, default `gemini-2.5-flash` via `GEMINI_API_KEY`) | Structured outputs and function calling with deterministic tool verification, a request timeout, and daily/monthly budgets. |

### 2.3 Codebase Module Structure
Enforce strict module boundaries so domain logic lives in server services—never inside React components or raw API route handlers:

```text
src/
├── app/                      # App Router pages and /api/v1/* route handlers
├── components/               # Shell, feature UI, shared UI primitives, NOVA drawer
├── lib/                      # Supabase clients, env, crypto, API responses, rate limits, demo data
└── modules/
    ├── spaces/               # life_spaces CRUD, seeds, daily activity
    ├── tasks/                # tasks, subtasks, labels, recurrence
    ├── calendar/             # events, unified projection, conflict detection
    ├── academics/            # sessions, semesters, courses, timetable, assignments, exams
    ├── projects/             # projects, milestones, progress
    ├── notes/                # notes, links, search
    ├── study/                # PDF extraction, study generation, local fallback
    ├── activity/             # daily movement totals and step detection
    ├── attachments/          # private storage upload/download
    ├── community/            # friends, groups, rooms, materials, chat, call authorization
    ├── notifications/        # reminders, transports, inbox, dispatch worker
    ├── preferences/          # scheduling, quiet hours, theme, timezone
    ├── profile/              # profile and role updates
    ├── ai-nova/              # orchestrator, tools, proposals, history, undo
    └── integrations/gcal/    # OAuth, encrypted tokens, two-way sync
```

---

## 3. Authentication, Security & Multi-Tenancy Readiness

### 3.1 Identity & Row-Level Security (RLS)
Even during single-user personal deployment, **every user-owned domain table MUST contain a non-null user reference** (`user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, or explicit participant/owner columns on relational tables such as friendships and memberships).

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
- OAuth `access_token` and `refresh_token` in `calendar_connections` are encrypted at rest using **AES-256-GCM** with an application-level key (`TOKEN_ENCRYPTION_KEY`), never stored in plaintext columns.
- The app fails closed when the encryption key is missing or shorter than 32 characters. Tokens written while the key was absent must be treated as readable; revoke them and have users reconnect.
- Gemini, VAPID, Resend, cron and service-role keys stay strictly server-side.
- Raw database, storage, OAuth and provider error messages are logged server-side and replaced with safe client messages.

### 3.3 Fail-Closed Configuration and Demo Mode
- Production without real Supabase configuration returns `503 SETUP_REQUIRED` from APIs and redirects pages to `/login`; it never falls back to a shared demo identity.
- Demo mode requires an explicit `NEXT_PUBLIC_DEMO_MODE=true` and is hard-disabled when `NODE_ENV=production`.
- Redirect targets are validated, so `next` parameters cannot send users off-site.
- Security headers include CSP, HSTS, frame protection, nosniff, referrer policy and a permissions policy.
- AI calls are rate-limited per minute and capped by atomic daily/monthly budgets; Gemini requests have a configurable timeout and a deterministic fallback.

### 3.4 Future SaaS Transition Path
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

    profiles ||--o{ community_friendships : participates
    profiles ||--o{ community_group_members : joins
    community_groups ||--o{ community_rooms : hosts
    community_rooms ||--o{ community_room_participants : has
    community_groups ||--o{ community_materials : shares
    community_groups ||--o{ community_messages : contains
    profiles ||--o{ study_documents : owns
    profiles ||--o{ daily_activities : owns
```

### 4.3 Core Database Tables (PostgreSQL)

All user-owned tables include `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, `user_id UUID NOT NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()` and `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`. Relational community tables use explicit participant columns (`requester_id`, `addressee_id`, `owner_id`, `host_id`) in place of a single `user_id`.

#### A. Identity, Preferences & Life Spaces
| Table | Key Columns & Types | Notes / Constraints |
| :--- | :--- | :--- |
| `profiles` | `id` (PK, FK `auth.users.id`), `full_name` TEXT, `avatar_url` TEXT, `timezone` TEXT (IANA, e.g. `'Africa/Lagos'`), `onboarding_completed` BOOL | Created via DB trigger on `auth.users` insert. |
| `user_preferences` | `user_id` (UNIQUE), `theme` TEXT (`'dark'`), `week_starts_on` INT (0-6), `work_day_start` TIME, `work_day_end` TIME, `default_reminder_minutes` INT, `nova_mode` TEXT (`'assistant'` \| `'manual'`), `nova_auto_create_simple_tasks` BOOL, `nova_auto_reschedule` BOOL, `quiet_hours_start` TIME, `quiet_hours_end` TIME, `height_cm` NUMERIC, `weight_kg` NUMERIC, `daily_step_goal` INT | Controls NOVA autonomy, scheduling constraints, quiet hours and activity estimates. |
| `life_spaces` | `user_id`, `name` TEXT, `slug` TEXT, `color_hex` TEXT, `icon` TEXT, `is_default` BOOL, `sort_order` INT | Seeded defaults: Academic, Personal, Career/Professional, Health & Spiritual. |

#### B. Tasks, Labels & Reminders (MVP)
| Table | Key Columns & Types | Notes / Constraints |
| :--- | :--- | :--- |
| `tasks` | `user_id`, `space_id` FK, `project_id` FK (nullable), `milestone_id` FK (nullable), `title` TEXT, `description` TEXT, `status` ENUM (`inbox`, `upcoming`, `in_progress`, `completed`, `cancelled`), `priority` ENUM (`low`, `medium`, `high`, `urgent`), `start_date` DATE, `due_at` TIMESTAMPTZ, `estimated_minutes` INT, `recurrence_rule` TEXT (RFC 5545 RRULE), `recurrence_parent_id` FK `tasks.id`, `completed_at` TIMESTAMPTZ, `archived_at` TIMESTAMPTZ | Indexes on `(user_id, status, due_at)` and `(user_id, project_id)`. |
| `subtasks` | `user_id`, `task_id` FK `tasks.id` ON DELETE CASCADE, `title` TEXT, `is_completed` BOOL, `sort_order` INT | Lightweight checklist items inside a task. |
| `labels` | `user_id`, `name` TEXT, `color_hex` TEXT | `UNIQUE (user_id, name)`. |
| `task_labels` | `user_id`, `task_id` FK, `label_id` FK | Composite PK `(task_id, label_id)`. |
| `reminders` | `user_id`, `target_type` ENUM (`task`, `event`, `assignment`, `exam`), `target_id` UUID, `remind_at` TIMESTAMPTZ, `channel` ENUM (`in_app`, `web_push`, `email`), `status` ENUM (`pending`, `queued`, `sent`, `dismissed`, `failed`), `idempotency_key` TEXT UNIQUE, `sent_at` TIMESTAMPTZ | Partial index on `(status, remind_at) WHERE status = 'pending'`; `queued` retries use the same `remind_at` filter. |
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

#### G. Community, Study and Activity (Shipped)
| Table | Key Columns & Types | Notes / Constraints |
| :--- | :--- | :--- |
| `profiles.role` | `role` TEXT (`student` \| `teacher`) | Captured at sign-up, editable in Settings, constrained by a CHECK. |
| `community_friendships` | `requester_id`, `addressee_id`, `status` TEXT CHECK (`pending`, `accepted`), UNIQUE pair, self-friendship blocked | A pending request becomes accepted; declining or removing deletes the row. Participants are frozen by policy. |
| `community_groups` | `owner_id`, `name`, `description` | One owner per group; creation restricted to authenticated users. |
| `community_group_members` | `group_id`, `user_id`, `role` TEXT CHECK (`owner`, `member`) | Membership is explicit; leaving/removal deletes the row. |
| `community_rooms` | `host_id`, `title`, `description`, `course_code`, `status` TEXT CHECK (`scheduled`, `live`, `ended`), `starts_at`, `ended_at` | Creation restricted to teacher profiles; ended rooms cannot be joined. |
| `community_room_participants` | `room_id`, `user_id`, `joined_at` | Composite PK `(room_id, user_id)`; private Realtime call topics authorize against participation or host status. |
| `community_materials` | `owner_id`, `group_id` or `room_id`, `title`, `description`, `url` | Exactly one of group/room; readable only by members/participants; URLs restricted to `http(s)`. |
| `community_messages` | `sender_id`, exactly one of `group_id`, `room_id`, `direct_user_id`, `body` (1–2000 chars) | Group chat, room chat and direct 1:1 chat with participant checks. |
| `study_documents` | `user_id`, `title`, `file_name`, `mime_type`, `size_bytes`, `page_count`, `text_length`, `storage_path`, `extracted_text`, `status`, `error_message` | PDFs up to 20 MB; text-based PDFs only; private storage path per user. |
| `daily_activities` | `user_id`, `activity_date`, `steps`, `distance_meters`, `active_energy_kcal`, `active_minutes` | One row per user per day; height, weight and step goal live on `user_preferences`. |

#### H. Personal OS Expansion (Release 2) and Google Calendar (Shipped)
- **Habits & Routines (R2):** planned `habits`, `habit_logs`, `routines`, `routine_items`.
- **Goals (R2):** planned `goals`, `goal_links`.
- **Life Records (R2):** planned `important_dates`, `subscriptions`, `contacts`, `personal_checklists`, `checklist_items`.
- **Google Calendar (shipped):** `calendar_connections` stores the provider account, encrypted access/refresh tokens, expiry, `sync_enabled`, `target_calendar_id`, `sync_token`, `last_synced_at` and `last_sync_error`; `calendar_sync_records` maps local entities to external calendars/events with a unique `(connection_id, local_entity_type, local_entity_id)` index.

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
   - Given a proposed `[start, end]` interval, runs a linear interval-overlap scan against all `is_busy = true` events, projected `class_sessions`, and `examinations`. Adjacent blocks do not conflict.
   - Supports excluding the record being edited by id or source id.
   - Returns exact colliding item IDs, titles, overlap minutes and the conflicting interval.

### 5.2 Recurrence & Rescheduling Engine
- **Recurrence Standard:** All recurring tasks and events store RFC 5545 `RRULE` strings (e.g., `FREQ=WEEKLY;BYDAY=MO,WE,FR`).
- **Task Completion Behavior:** When a recurring task is marked `completed`, the service computes the next occurrence from the `RRULE` and creates the next `tasks` row (linking `recurrence_parent_id`), copying labels and resetting subtasks. The two writes are separate statements, not a single database transaction, so the next instance is created only after the completion write succeeds.
- **Smart Rescheduling Rules:**
  - Candidate pool: tasks with `status IN ('upcoming', 'in_progress')` and `due_at < now()` (or incomplete tasks from yesterday).
  - Available slots: `[work_day_start, work_day_end]` minus busy blocks minus configurable buffer (default 10 min).
  - Prioritization sort: `urgent > high > medium > low`, then earliest `due_at`, then `estimated_minutes`.

### 5.3 Reliable Reminder & Notification Pipeline (As Built)
- **Scheduling:** Whenever a task, event, assignment or exam is created/updated with a reminder offset (default 15 minutes), the domain service upserts a deterministic `reminders` row keyed by `{target_type}:{target_id}:{channel}:{offset_minutes}`. Re-scheduling the same reminder updates its time rather than duplicating it.
- **Dispatch worker:** `GET /api/v1/notifications/dispatch` is called by the Vercel cron in `vercel.json` every five minutes. It requires `Authorization: Bearer CRON_SECRET`, compared in constant time. Without the service-role key it returns `503 SETUP_REQUIRED`; it never pretends success.
- **No user session:** The worker uses `createSupabaseAdminClient()` and filters every query by `user_id`, because the service-role client bypasses RLS. It must never call the signed-in cookie client.
- **Selection:** The worker reads `user_ids` with due reminders, then for each user selects `status IN ('pending', 'queued')` and `remind_at <= now() + 1 minute`, limited to 100 rows per user.
- **Quiet hours:** Non-in-app reminders that fall inside quiet hours are stored as `queued` and retried on the next worker run. In-app reminders still deliver. Quiet hours and timezone come from `user_preferences`.
- **Claiming:** A reminder is claimed by `UPDATE ... SET status = 'sent', sent_at = now()` with an `id IN ('pending','queued')` guard, so overlapping workers cannot send the same reminder twice.
- **Delivery:** `in_app` needs no external delivery. `web_push` uses VAPID subscriptions and removes `404`/`410` endpoints. `email` uses Resend and reads the address from the Supabase auth record, since `public.profiles` has no email column. Missing credentials produce a logged skip, not an error.
- **Failure state:** A failed push or email send marks the reminder `failed`. The only automatic retry path today is the quiet-hours `queued` state; there is no exponential-backoff queue.
- **Observability:** The cron response returns `users`, `user_ids`, `dispatched`, `deferred` and `stalled`. A user selected as due but producing zero progress logs `reminder.worker_no_progress`, which catches a silent RLS or filter mismatch.
- **Deployment constraint:** Vercel plans that do not allow five-minute cron can call the same endpoint from an external scheduler; the endpoint contract does not change.

### 5.4 Google Calendar Sync Strategy (Shipped)
- **Canonical Rule:** NIVORA works fully without Google Calendar connected.
- **Inbound Sync:** Uses Google Calendar `events.list` with `syncToken` where possible. External events are written with `source_type = 'gcal_external'` and remain clearly separated from NIVORA-owned records.
- **Outbound Sync:** NIVORA events and class sessions push to the configured target calendar (`target_calendar_id`, default `primary`). Sync records map local entities to external events so updates do not create duplicates.
- **Conflict Policy:** If an event changed on both sides between syncs, NIVORA flags a sync conflict instead of silently overwriting user data. `last_sync_error` and `last_synced_at` are stored on the connection.
- **Secrets:** OAuth tokens are encrypted with AES-256-GCM; sync work uses the signed-in user's server client for user-triggered syncs.

---

## 6. AI Assistant (NOVA) Technical Specification

### 6.1 Architectural Principle: Grounded, Deterministic, Reversible
Per `NIVORA_PRD.md` Section 6, 8, and 18:
- NOVA must **never invent** tasks, events, or deadlines.
- NOVA must **never compute schedules or free/busy overlap in LLM prose alone**—it must invoke deterministic backend tools.
- Every state-changing AI action is logged to `ai_actions` with `before_state` and `after_state`.

### 6.2 Execution Pipeline
1. **Context Assembly (Bounded Token Budget):**
   - On each turn, a server-side context builder injects a compact JSON snapshot: current local date/time + IANA timezone, the working window, open tasks, today's busy blocks, deterministic free slots, and `user_preferences.nova_mode`.
   - Conversation history is loaded per conversation. Full notes and documents are not stuffed unconditionally into the system prompt.
2. **Permission & Policy Gate (As Built):**
   - **Context, not read tools:** a bounded server-side snapshot is injected with the real local time, timezone, working window, open tasks, today's busy blocks and deterministic free slots. NOVA cannot query arbitrary tables.
   - **Direct execute:** `create_task` creates a real task immediately and writes an `ai_actions` row so it can be undone. `schedule_plan` writes conflict-free time blocks immediately when the user explicitly asks to schedule or time-block.
   - **Propose:** `propose_schedule` stages an `ai_proposals` row with pending status; nothing is written to the calendar until the user approves.
   - **Deterministic fallback:** if the model replies with text when a direct schedule was requested, the server schedules from the free slots itself. If Gemini is unavailable, a local assistant produces a grounded deterministic reply.
   - **Destructive actions:** deleting records and moving several existing commitments are not exposed as NOVA tools.
3. **Approval & Undo Mechanics:**
   - Approving a proposal re-runs conflict verification against current busy blocks, applies the operations, writes `ai_actions` rows with before/after state, and marks the proposal approved.
   - `POST /api/v1/ai/actions/:id/revert` restores the prior state when `is_reverted = false`.
   - Scheduled blocks trigger Google Calendar sync in the background when a connection is active.

### 6.3 Prompt Injection & Failure Resilience
- Untrusted text from external synced Google Calendar event descriptions or pasted note snippets is treated as data, not instructions; NOVA only sees a bounded, server-built context snapshot.
- Gemini requests have a configurable timeout (`GEMINI_REQUEST_TIMEOUT_MS`, default 45 seconds). Rate limits apply per minute, and atomic daily/monthly budgets (`0012_ai_usage.sql`) stop runaway spend.
- If Gemini returns 429/5xx, times out, or is not configured, the assistant degrades to a grounded deterministic response and every manual feature remains functional. Provider error details are logged, never returned to the client.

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

### 7.2 Core Endpoint Groups (As Built)
- **Dashboard:** `GET /api/v1/dashboard/today`, `GET /api/v1/activity/today`.
- **Tasks:** `GET/POST /api/v1/tasks`, `PATCH/DELETE /api/v1/tasks/:id`, `POST /api/v1/tasks/:id/complete`, `POST /api/v1/tasks/:id/subtasks`, `POST /api/v1/tasks/:id/time-block`.
- **Calendar:** `GET /api/v1/calendar/unified`, `POST /api/v1/calendar/check-conflicts`, `GET/POST /api/v1/events`.
- **Academics:** `/api/v1/academics/sessions`, `/semesters`, `/courses`, `/courses/:id/timetable`, `/courses/:id/assignments`, `/courses/:id/exams`.
- **Projects, Notes & Study:** `/api/v1/projects`, `/projects/:id/milestones`, `/api/v1/notes`, `/api/v1/study/documents`, `/api/v1/study/generate`.
- **Attachments:** `GET/POST /api/v1/attachments`, `GET/DELETE /api/v1/attachments/:id`, `GET /api/v1/attachments/:id/download`.
- **Community:** `/api/v1/community`, `/friends`, `/friends/:id`, `/groups`, `/groups/:id`, `/rooms`, `/rooms/:id`, `/materials`, `/messages`, `/conversations`, `/calls`.
- **Notifications:** `GET /api/v1/notifications/inbox`, `POST /api/v1/notifications/push-subscribe`, `GET/POST /api/v1/notifications/dispatch`, `POST /api/v1/reminders/:id/dismiss`.
- **Integrations:** `/api/v1/integrations/gcal/connect`, `/callback`, `/status`, `/sync`, `/disconnect`.
- **Profile & Settings:** `GET/PATCH /api/v1/profile`, `/api/v1/settings/preferences`, `/api/v1/spaces`.
- **NOVA AI:** `POST /api/v1/ai/chat` (SSE stream), `GET /api/v1/ai/conversations`, `GET /api/v1/ai/conversations/:id/messages`, `POST /api/v1/ai/proposals/:id/approve`, `POST /api/v1/ai/proposals/:id/reject`, `POST /api/v1/ai/actions/:id/revert`.
- **Health:** `GET /api/v1/health` reports database, AI, push and email configuration without exposing secrets.

### 7.3 Frontend UX & Design System Requirements
- **Theme:** Dark by default (`#09090B` / zinc-950 surface hierarchy, crisp 1px borders, high-contrast semantic space badges, optional light mode toggle in Settings).
- **Global Quick Capture (`Cmd/Ctrl + K`):** Instant modal to create a task, event, or quick note, or send a one-line command directly to NOVA from anywhere in the app.
- **Dual NOVA Surface:**
  1. Persistent collapsible right-hand drawer (accessible on Dashboard, Calendar, Course Workspace, Projects).
  2. Dedicated `/assistant` full-page workspace for planning sessions, weekly reviews, and inspecting `ai_actions` audit history.
- **Responsive Breakpoints:** Desktop (`>=1280px`: sidebar + main + optional NOVA drawer), Tablet (`768px–1279px`: collapsible nav), Mobile (`<768px`: bottom bar with Command Centre / Tasks / Calendar / Academics / Community / More).

---

## 8. Non-Functional Requirements, Testing & Observability

### 8.1 Performance & Reliability Targets
| Metric | Target |
| :--- | :--- |
| Dashboard SSR / Initial Interactive Load | `< 1.5s` p95 |
| Standard CRUD API Latency | `< 200ms` p95 |
| Unified Calendar Range Query (30-day month) | `< 300ms` p95 |
| NOVA First-Token Streaming Latency | `< 1.5s` p95 |
| Reminder Delivery Tolerance | Within one cron interval (currently five minutes) of `remind_at`; `>= 99.5%` delivery success. A one-minute scheduler would be needed for `±60s`. |
| Database Backup & Recovery | Supabase Automated Daily Backups + Point-in-Time Recovery (PITR) |

These remain engineering targets; no production load test has been run yet. The repository build, typecheck, lint, unit suite and audit are green.

### 8.2 Verification & Testing Strategy (Current)
1. **Unit Tests (Vitest):**
   - Recurrence expansion, DST/date helpers and task filters.
   - Conflict detection and rescheduling edge cases.
   - Zod update schemas, including the Zod 4 partial-default regression.
   - Reminder claim/dispatch logic, including the worker's service-role path, queued retries and auth-record email lookup.
   - Google Calendar mapping and AES-256-GCM token encryption.
   - Community call authorization and private channel behaviour.
2. **Database & API Integration Tests:**
   - A two-account RLS test is specified but **not yet run against a live database**: User B must fail to read or mutate User A's tasks, notes, courses, proposals and community rows; direct PostgREST calls and signed-out calls must also fail.
3. **AI Evaluation:**
   - Deterministic orchestrator tests cover scheduling and fallback behaviour. A live golden-prompt evaluation suite is not automated yet.
4. **End-to-End Tests:**
   - Journeys A–G are manually exercised. Playwright coverage is not implemented.

**Verified in the repository:** `npm run typecheck`, `npm run lint`, `npm test` (21 files / 122 tests), `npm run build` and `npm audit` (0 vulnerabilities) all pass. CI runs the same commands on every push, plus Gitleaks secret scanning and Dependabot updates.

### 8.3 Observability & Metrics Instrumentation
`src/lib/logger.ts` emits structured JSON logs. No external telemetry sink or product-analytics pipeline is wired up yet; the event names below are the logging contract the domain services use.
- `task.created`, `task.completed` (with `on_time: boolean`)
- `calendar.conflict_detected`
- `ai.proposal_created`, `ai.proposal_approved`, `ai.proposal_rejected`, `ai.action_reverted`, plus token cost and latency
- `reminder.dispatched`, `reminder.push_failed`, `reminder.email_failed`, `reminder.email_lookup_failed`, `reminder.worker_no_progress`
- `gcal.sync_completed`, `gcal.sync_failed`
- `community.call_*` and storage upload failures, with provider detail kept server-side

The health endpoint reports database, Gemini, push and email readiness without exposing credentials.

---

## 9. Phased Engineering Delivery Plan

| Phase | Engineering Scope | Status / Exit Criteria |
| :--- | :--- | :--- |
| **Phase 1: Foundation** | Next.js + Tailwind design system, Supabase schema & RLS migrations, Auth, `profiles`, `user_preferences`, `life_spaces`, App Shell + `Cmd/Ctrl+K` capture. | **Complete.** Auth works, RLS is enabled, CI is green. |
| **Phase 2: Core Productivity & Academics** | Tasks (subtasks, labels, recurrence), Unified Calendar (FullCalendar + time-blocking + conflict engine), Reminders pipeline (in-app + Web Push/Email + cron), Academics (sessions, semesters, courses, timetable projection, assignments, exams), Dashboard. | **Complete.** Journeys A, C and G work end-to-end in the app. |
| **Phase 3: Projects & Knowledge** | Projects, milestones, board/list views, notes, full-text search, attachments, PDF Study Library. | **Complete.** |
| **Phase 4: NOVA AI Assistant** | Orchestrator, bounded context, direct and proposed tools, approval cards, `ai_actions` audit log + undo, daily plan and rescheduling. | **Complete.** Journeys B and D pass; deterministic fallback works without a key. |
| **Phase 5: Personal OS Expansion (R2)** | Habits, Goals, Personal Records, Weekly Review automation. | **Deferred.** Not in the shipped navigation. |
| **Phase 6: Community & Integrations** | Community friends/groups/rooms/materials/chat/calls, private Realtime topics, Google Calendar two-way sync, mobile polish. | **Complete.** |
| **Phase 7: Launch Readiness** | Apply migrations to production, two-account RLS test, external credentials, cron plan, live NOVA/email/push/GCal verification, key rotation. | **In progress.** Repository work is complete; environment verification remains. |

---

## 10. Launch Checklist and Remaining Work

### 10.1 Apply the schema
1. Set `SUPABASE_ACCESS_TOKEN` in `.env.local`, or use the Supabase SQL editor.
2. Run `npm run db:migrate` (migrations `0001`–`0012`), then `npm run db:verify`.
3. Confirm `supabase/setup.sql` builds the same schema as the ordered migrations.
4. Rotate the service-role key after database setup and update the hosting environment.

### 10.2 Prove RLS
With users A and B:
- A's JWT must not read or mutate B's tasks, notes, courses, projects, reminders, attachments, study documents, AI conversations, proposals and actions.
- A must not read B's friendships, groups, rooms, materials or direct messages.
- Direct PostgREST requests with A's JWT must fail or return zero rows for B's data.
- Signed-out requests must be rejected.
- Group/room material access must be limited to members and participants.
- Save this as a runnable CI test once a local Supabase instance is available.

### 10.3 Configure the environment
- Supabase URL and anon key.
- `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` for the reminder worker.
- `TOKEN_ENCRYPTION_KEY` (32+ characters) before any Google connection.
- `GEMINI_API_KEY`, optional `GEMINI_MODEL`, `GEMINI_REQUEST_TIMEOUT_MS`, AI budget limits.
- `RESEND_API_KEY` and `REMINDER_EMAIL_FROM`.
- VAPID public/private keys and subject.
- `NEXT_PUBLIC_APP_URL`, Google OAuth client and callback URL.
- Optional TURN relay for restrictive networks.
- Supabase Auth redirect URLs, custom SMTP and rate limits.
- A hosting plan or external scheduler that supports the desired cron frequency.

### 10.4 Verify live behaviour
- NOVA answers with Gemini and falls back safely when the key is removed.
- Study generation produces live results and the local fallback still works.
- A reminder fires with the browser closed, and quiet-hours reminders retry after quiet hours.
- Email and Web Push arrive on a real device.
- Google Calendar connects, syncs both directions, and disconnects cleanly.
- Cross-device sign-in and password reset work.
- Production without configuration returns `503 SETUP_REQUIRED`, never demo data.

### 10.5 Known non-blocking limitations
- Reminder retries beyond the quiet-hours `queued` state are not implemented.
- The queued status is not covered by the original partial reminder index.
- Playwright and live AI evaluation suites are not automated yet.
- Habits, goals and personal records remain deferred.
