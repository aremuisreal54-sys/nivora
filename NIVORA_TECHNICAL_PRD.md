# NIVORA: Technical Product Requirements Document

**Version:** 3.0 (engineering reference) · **Date:** 13 December 2026
**Source product PRD:** [NIVORA_PRD.md](./NIVORA_PRD.md) (v3.0)
**Architecture style:** Modular monolith: Next.js + Supabase + deterministic scheduling and NOVA orchestration
**Build state:** MVP built · **Release state:** Pre-launch, not live-verified
**Verification note:** Product scope, risks and open questions are unchanged from the product PRD. Repository claims in this document were spot-checked against the code on 13 December 2026. Claims that depend on Supabase, Gemini, Resend, Web Push or Google OAuth are marked **not live-verified** until the launch gate is passed.

---

## 1. Purpose and reading guide

This document is the engineering companion to `NIVORA_PRD.md` v3.0. It translates the product scope into:

- the MVP boundary and release state;
- the system architecture and module map;
- the data model and migration history;
- the security and tenancy model;
- the domain engines, including the reminder worker and NOVA;
- the API and frontend contract;
- the verification strategy;
- a build-to-MVP plan and launch gate.

It does not add product scope. Where the product PRD states a capability that is not implemented as a discrete tool or is not yet verified, this document records the gap rather than claiming it is complete.

### 1.1 Status labels

| Label | Meaning |
| :--- | :--- |
| **Built** | Code exists in the repository and passes typecheck, lint, tests and build. |
| **Partial** | Some of the behaviour exists; the stated product behaviour is not fully covered. |
| **Deferred** | Intentionally outside version one. |
| **Verified** | Exercised against the real external service or a live database. |
| **Not live-verified** | Code exists, but the end-to-end path has not been proven against real credentials or a live database. |

### 1.2 MVP definition

MVP means the product can deliver the version-one promise in the product PRD: accounts, tasks and calendar, academics, reliable reminders, NOVA-assisted planning, and the supporting modules and Community that are already built. It does **not** mean the product is ready for public traffic. Public launch additionally requires the launch gate in section 10.

---

## 2. MVP boundary and release state

| Area | Product reference | Build | Live verification |
| :--- | :--- | :--- | :--- |
| Authentication, profiles, onboarding | US1, 4.1 | Built | Not live-verified |
| Dashboard / Command Centre | US3, 4.2 | Built | Local only |
| Tasks, labels, subtasks, recurrence | US2, 4.1 | Built | Local only |
| Unified calendar, events, conflict detection | US3, US6, 4.1 | Built | Local only |
| Academics, timetable, assignments, exams | US4, US5, 4.1 | Built | Local only |
| Reminders: in-app, email, Web Push, cron | US7, 4.1 | Built | Not live-verified |
| NOVA: task creation, planning, proposals, undo | US8, 4.1 | Built | Not live-verified |
| Projects, notes, attachments | 4.2 | Built | Local only |
| Study Library | US9, 4.2 | Built | Not live-verified |
| Activity tracking | 4.2 | Built | Local only |
| Community: friends, groups, chat, calls, rooms | US10, 4.3 | Built | Not live-verified |
| Google Calendar sync | 4.2 | Partial | Not live-verified |
| Settings, themes, preferences | 4.2 | Built | Local only |
| Habits, goals, personal records | 4.4 | Deferred | — |
| Finance, analytics, workspaces, billing | 4.4 | Deferred | — |

**MVP conclusion:** all version-one capability areas are built, so no new product area is required to reach the MVP definition. The remaining work is verification, configuration, data-policy decisions and the agreed risk fixes. The one scope-alignment item is the NOVA capability statement in section 7.6: either implement the missing tools or narrow the claim before launch.

---

## 3. Architecture

### 3.1 System shape

```mermaid
flowchart TB
    subgraph Client["Browser / responsive web"]
        UI["Next.js App Router UI"]
        Cal["FullCalendar"]
        State["Zustand UI state"]
        SW["Service worker: Web Push"]
    end

    subgraph Server["Next.js on Vercel"]
        Routes["/api/v1/* route handlers and server functions"]
        Services["Domain services in src/modules/*"]
        Zod["Zod validation"]
        Logger["Structured JSON logger"]
    end

    subgraph Supabase["Supabase"]
        PG[("PostgreSQL + RLS")]
        Auth["Auth (JWT)"]
        Storage["Storage (private buckets)"]
        Realtime["Realtime (private call topics)"]
    end

    subgraph External["External services"]
        Gemini["Google Gemini"]
        GCal["Google Calendar API"]
        Push["Web Push (VAPID)"]
        Email["Resend"]
    end

    Cron["Vercel Cron every 5 minutes"] --> Routes

    UI --> Routes
    Cal --> Routes
    Routes --> Zod --> Services
    Services --> PG
    Routes --> Auth
    Services --> Storage
    Services --> Realtime
    Services --> Gemini
    Services --> GCal
    Services --> Push
    Services --> Email
    Push --> SW
```

**Rules of the architecture**

- UI components do not own domain rules. Business logic lives in `src/modules/*` services.
- Every route validates input with Zod and returns the standard API envelope.
- User-facing requests use the cookie-backed server client so Postgres RLS applies.
- Background workers use the server-only service-role client and must filter every query by `user_id`.
- No long-lived job runner is bundled. The reminder worker is a secret-protected HTTP endpoint called by cron.

### 3.2 Technology stack

| Layer | Choice | Notes |
| :--- | :--- | :--- |
| Framework | Next.js 15 App Router, React 19, TypeScript strict | Server routes and client UI in one deployment. |
| Styling | Tailwind CSS 4, local UI primitives, Lucide | Dark-first token system; no heavyweight UI dependency. |
| Calendar | FullCalendar | Day, week and month views; drag scheduling. |
| Client state | Zustand | Ephemeral UI state only; server data is fetched through `/api/v1/*` and RSC. |
| Validation | Zod 4 | Shared request, form and tool-argument validation. |
| Database and auth | Supabase PostgreSQL, Supabase Auth, RLS | Database-enforced tenant isolation with `auth.uid()`. |
| AI | Google Gemini via `@google/genai` | Default model selected by `GEMINI_MODEL`; timeout and budget controls. |
| Notifications | Web Push (VAPID), Resend email, in-app inbox | Background delivery via cron. |
| Hosting and jobs | Vercel, Vercel Cron | Five-minute reminder schedule in `vercel.json`. |

### 3.3 Module map

```text
src/
├── app/                      App Router pages and /api/v1/* route handlers
├── components/               Shell, feature UI, shared primitives, NOVA drawer
├── lib/                      Supabase clients, env, crypto, API responses, rate limits, demo data
└── modules/
    ├── spaces/               Life spaces, seed data, daily activity
    ├── tasks/                Tasks, subtasks, labels, recurrence completion
    ├── calendar/             Events, unified projection, conflict engine, rescheduling
    ├── academics/            Sessions, semesters, courses, timetable, assignments, exams
    ├── projects/             Projects, milestones, progress
    ├── notes/                Notes, links, full-text search
    ├── study/                PDF extraction, generation, local fallback
    ├── activity/             Daily movement totals
    ├── attachments/          Private storage upload and download
    ├── community/            Friends, groups, rooms, materials, chat, call authorization
    ├── notifications/        Reminders, transports, inbox, dispatch worker
    ├── preferences/          Scheduling, quiet hours, theme, timezone
    ├── profile/              Profile and role updates
    ├── ai-nova/              Orchestrator, tools, proposals, history, undo
    └── integrations/gcal/    OAuth, encrypted tokens, sync
```

### 3.4 Request and background flow

**User request:** browser → route handler → Zod → service → Supabase with the user session → safe JSON response. Domain errors become `ServiceError`; unknown errors are logged and returned as a generic `INTERNAL_ERROR`.

**Background reminder:** Vercel Cron → `GET /api/v1/notifications/dispatch` → constant-time `CRON_SECRET` check → service-role client → per-user reminder selection → delivery → status update.

**NoVA turn:** route handler → conversation load → bounded context build → Gemini call with tool declarations → deterministic validation and execution/proposal path → persisted message, proposal or action → response.

### 3.5 Demo mode and production mode

| Condition | Behaviour |
| :--- | :--- |
| No Supabase configured, `NEXT_PUBLIC_DEMO_MODE=true`, not production | In-memory demo data and a shared demo identity for local development. |
| No Supabase configured, production | APIs return `503 SETUP_REQUIRED`; pages redirect to `/login`. Never falls back to demo data. |
| Supabase configured | Real authentication and RLS. Demo mode is disabled when `NODE_ENV=production`. |

Demo data lives in memory. Restarting or hot-reloading resets it.

---

## 4. Identity, roles, security and data isolation

### 4.1 Authentication

- Email/password sign-up and sign-in.
- Magic-link sign-in.
- Password reset.
- Auth callback exchanges the code for a cookie-backed session.
- `profiles` and `user_preferences` rows are created by a database trigger on `auth.users`.
- Onboarding completion is stored on `profiles`.
- Production requires Supabase Auth redirect URLs and, for real cross-device confirmation, custom SMTP.

### 4.2 Roles and permissions

| Role | Storage | Rights |
| :--- | :--- | :--- |
| Student / teacher | `profiles.role`, constrained to `student` or `teacher` | Profile role controls class-room hosting. Editable in Settings (risk R1). |
| Group owner / member | `community_group_members.role`, constrained to `owner` or `member` | Owner manages the group; member participates. |
| Room host | `community_rooms.host_id` | Host can manage the room and remove participants. |
| Room participant | `community_room_participants` | Can join while the room is open, chat, and join the call. |
| NOVA | No database role | Reads only the bounded context snapshot; writes through tools. |
| Reminder worker | Service role, server-only | Delivers reminders; every query is scoped by `user_id`. |

### 4.3 Row-level security

RLS is enabled on every user-owned table. Policies use `auth.uid()` or explicit participant checks.

- Personal data tables use `user_id = auth.uid()` for select, insert, update and delete.
- Community tables use participant, friendship, membership or host checks.
- Direct messages require an accepted friendship between sender and recipient.
- Room messages require current room participation.
- Materials are readable by group members or room participants only.
- Storage objects are restricted to the owning user's folder.
- Signed-out requests have no `auth.uid()` and therefore cannot read user rows.

**Launch requirement:** this must be proven with two real accounts, direct PostgREST calls and signed-out calls. The test is specified but **not yet run against a live database**.

### 4.4 Service-role and worker rules

- `SUPABASE_SERVICE_ROLE_KEY` is server-only. It must never appear in a `NEXT_PUBLIC_` variable or client bundle.
- The cookie client is never used in cron, worker, webhook or sessionless paths.
- Every service-role query is explicitly filtered by `user_id`, even when the table also has RLS.
- An empty result where data should exist is treated as a failure and logged.
- The cron secret is checked before any work and compared in constant time.
- Explicit worker calls that pass `x-user-id` also require `CRON_SECRET` and a valid UUID.

### 4.5 Secrets and tokens

- Google OAuth access and refresh tokens are encrypted with AES-256-GCM using `TOKEN_ENCRYPTION_KEY`.
- The app fails closed if the key is missing or shorter than 32 characters.
- Tokens written while the key was absent must be treated as readable: revoke them and have users reconnect.
- Gemini, Resend, VAPID, cron and service-role keys stay server-side.
- Provider error details are logged server-side and replaced with safe client messages.

### 4.6 Fail-closed and browser hardening

- Production without Supabase returns `503 SETUP_REQUIRED`; it never serves demo data.
- Redirect targets are validated so `next` cannot leave the site.
- Security headers include CSP, HSTS, frame protection, nosniff, referrer policy and a permissions policy.
- API responses use `Cache-Control: no-store`.
- Zod validation errors return `BAD_REQUEST` with flattened field details; unknown errors are sanitised.

### 4.7 Security risks carried from the product PRD

| Risk | Technical exposure | Recommended fix |
| :--- | :--- | :--- |
| R1: role is self-editable | A student can switch to teacher and create a class room. | Verify teacher accounts, require an allow-list, or restrict host rights to the room creator. |
| R2: no block, report or moderation | Community chat and calls have no user-level safety controls. | Add block and report before Community launch, or disable Community at launch. |
| R3: minors | Chat and calls could be used by under-18 users. | Restrict launch to adults until consent and safeguarding controls exist. |
| R4: health data | Height, weight and activity have no privacy notice, export or deletion flow. | Add notice, export and account deletion; obtain Nigeria Data Protection Act 2023 advice. |

---

## 5. Data model

### 5.1 Migration history

| Migration | Contents |
| :--- | :--- |
| `0001_initial_schema.sql` | Profiles, preferences, life spaces, projects, milestones, tasks, subtasks, labels, task labels, events, event exceptions, reminders, push subscriptions, academic sessions, semesters, courses, class sessions, assignments, exams, learning resources, notebooks, notes, note links, attachments, AI conversations, AI messages, AI proposals, AI actions, calendar connections, calendar sync records. |
| `0002_runtime_support.sql` | Event-linked exams, retry counters, storage bucket policies. |
| `0003_study_library.sql` | Study documents, extracted text and status. |
| `0004_activity_tracking.sql` | Daily activity plus height, weight and step goal. |
| `0005_community.sql` | Friendships, groups, members, rooms, participants, materials, messages, profile role. |
| `0006_grants.sql` | API role grants; RLS still restricts rows. |
| `0007_gcal_sync.sql` | Target calendar, sync token and sync error fields. |
| `0008_community_hardening.sql` | Material and membership policy hardening. |
| `0009_direct_friend_chat.sql` | Direct one-to-one friend chat. |
| `0010_security_hardening.sql` | Friendship, group, room, participant and material policy hardening. |
| `0011_private_call_channels.sql` | Private Realtime call authorization. |
| `0012_ai_usage.sql` | Atomic daily and monthly AI usage counters. |

`supabase/setup.sql` mirrors the ordered migrations. Applied migrations are never edited.

### 5.2 Entity relationships

```mermaid
erDiagram
    profiles ||--|| user_preferences : has
    profiles ||--o{ life_spaces : owns
    profiles ||--o{ tasks : owns
    profiles ||--o{ events : owns
    profiles ||--o{ projects : owns
    profiles ||--o{ notes : owns
    life_spaces ||--o{ tasks : groups
    projects ||--o{ tasks : contains
    projects ||--o{ milestones : contains
    tasks ||--o{ subtasks : contains
    tasks ||--o{ reminders : schedules
    events ||--o{ reminders : schedules
    tasks ||--o{ events : "time-blocked as"
    academic_sessions ||--o{ semesters : contains
    semesters ||--o{ courses : contains
    courses ||--o{ class_sessions : schedules
    courses ||--o{ assignments : contains
    courses ||--o{ examinations : contains
    courses ||--o{ learning_resources : contains
    assignments ||--|| tasks : "canonical task"
    notebooks ||--o{ notes : contains
    notes ||--o{ note_links : links
    notes ||--o{ attachments : has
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

### 5.3 Core tables and constraints

All user-owned tables include `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, `user_id UUID NOT NULL`, `created_at` and `updated_at`. Relational community tables use explicit participant columns instead of a single `user_id`.

| Table | Key columns | Notes |
| :--- | :--- | :--- |
| `profiles` | `id` (FK `auth.users`), `full_name`, `avatar_url`, `timezone`, `onboarding_completed`, `role` | Created by trigger. `role` is `student` or `teacher`. Signed-in users can view the community directory (known exposure). |
| `user_preferences` | `theme`, `week_starts_on`, `work_day_start`, `work_day_end`, `default_reminder_minutes`, `nova_mode`, quiet hours, height, weight, step goal | One row per user. |
| `life_spaces` | `name`, `slug`, `color_hex`, `icon`, `is_default`, `sort_order` | Seeded defaults on sign-up. |
| `tasks` | `space_id`, `project_id`, `title`, `description`, `status`, `priority`, `start_date`, `due_at`, `estimated_minutes`, `recurrence_rule`, `recurrence_parent_id`, `completed_at` | Status enum: inbox, upcoming, in_progress, completed, cancelled. |
| `subtasks` | `task_id`, `title`, `is_completed`, `sort_order` | Cascade on task delete. |
| `labels`, `task_labels` | Label name and colour; join table | Unique label per user. |
| `events` | `space_id`, `task_id`, `title`, `category`, `start_at`, `end_at`, `is_all_day`, `timezone`, `recurrence_rule`, `source_type`, `is_busy` | `end_at > start_at`. Source: manual, time_block, gcal_external. |
| `event_exceptions` | Source type, source id, original start, exception type, overrides | Supports cancelling or moving one recurrence instance. |
| `reminders` | `target_type`, `target_id`, `remind_at`, `channel`, `status`, `idempotency_key`, `sent_at` | Status: pending, queued, sent, dismissed, failed. Unique idempotency key. |
| `academic_sessions`, `semesters`, `courses`, `class_sessions` | Academic year, semester dates, course code and lecturer, weekly class time and venue | Class sessions are projected onto the calendar; they are not duplicated as events. |
| `assignments`, `examinations` | Assignment linked to a canonical task; exam date, duration and venue | Assignment status and deadline live on the linked task. |
| `learning_resources` | Course resource link, file or text | Course workspace. |
| `projects`, `milestones` | Status, due date, colour; milestone completion and order | Project progress is computed from tasks and milestones. |
| `notebooks`, `notes`, `note_links`, `attachments` | Note markdown, type, archive, search vector; polymorphic links; file metadata | Full-text search via GIN index. Attachment limit is 10 MB. |
| `ai_conversations`, `ai_messages`, `ai_proposals`, `ai_actions` | Conversation title and context; role and tool calls; proposal type, operations, status; action type, target table/id, permission level, revert flag | AI action log is the undo source. `before_state`/`after_state` exist but are not populated by the current executor. |
| `calendar_connections`, `calendar_sync_records` | Provider, account, encrypted tokens, expiry, target calendar, sync token, status, external ids and etag | Tokens are encrypted at rest. |
| `community_friendships` | `requester_id`, `addressee_id`, `status` (`pending`, `accepted`) | Unique pair; self-friendship blocked. |
| `community_groups`, `community_group_members` | Owner, name, description; member role `owner` or `member` | Group membership is explicit. |
| `community_rooms`, `community_room_participants` | Host, title, description, course code, status (`scheduled`, `live`, `ended`), start and end; participant join time | Teacher-only creation; ended rooms cannot be joined. |
| `community_materials` | Owner, group or room, title, description, URL | Exactly one of group or room; `http(s)` URLs only. |
| `community_messages` | Sender, exactly one of group, room or direct recipient, body | Body length 1–2000. Direct messages require an accepted friendship. |
| `study_documents` | Title, file name, MIME type, size, page count, text length, storage path, extracted text, status, error | PDF limit 20 MB; text-based only; private path per user. |
| `daily_activities` | Activity date, steps, distance, active energy, active minutes | One row per user per day. |
| AI usage counters (`0012`) | User and period counters | Atomic daily and monthly budget checks. |

### 5.4 Storage

- Attachments bucket is private; objects are stored under `<user_id>/attachments/<target_type>/<id>/<safe_file_name>`.
- Study PDFs are stored under a private per-user path.
- Storage policies restrict objects to the owning user.
- Download URLs are short-lived signed URLs.
- Display filenames are currently stored as provided; sanitise before rendering or returning in headers (known gap).

### 5.5 Known data-model gaps

| Gap | Impact | Recommendation |
| :--- | :--- | :--- |
| Attachment `target_id` is not ownership-checked on upload | A user could attach a file to another user's record id, though RLS still limits reads. | Verify the target row belongs to the caller before insert. |
| Profile directory is readable by every signed-in user | Names, avatars, timezones and roles are discoverable. | Restrict to friends, groups and rooms, or reduce the exposed columns. |
| Account deletion has no defined cascade/retention policy | Groups, messages and files may outlive the account or be deleted unexpectedly. | Decide and document the policy; add export and deletion flow. |
| Display filenames are not sanitised | Potential rendering or header issues with hostile filenames. | Sanitise on display and on `Content-Disposition`. |
| Reminder `queued` status is not in the partial index | Retry queries can degrade as the table grows. | Add an index covering pending and queued rows in a new migration. |

---

## 6. Domain engines

### 6.1 Unified calendar and conflict detection

The calendar service projects a single range from:

- fixed events;
- recurring events expanded by `rrule`, with `event_exceptions` applied;
- class sessions projected from active semesters and weekly timetable rows;
- examinations;
- task deadlines as non-blocking markers unless a time block exists.

`detectConflicts` is deterministic and never delegated to the model. It:

- compares the candidate interval against busy intervals;
- allows adjacent intervals;
- skips non-busy items;
- supports excluding the record being edited;
- returns conflicting ids, titles, overlap minutes and intervals.

### 6.2 Recurrence and rescheduling

- Recurrence uses RFC 5545 `RRULE` strings.
- Completing a recurring task computes the next occurrence and inserts a new task linked by `recurrence_parent_id`.
- The next task copies labels and resets subtasks.
- The completion and next-occurrence writes are separate statements, not a database transaction. The next task is created only after the completion write succeeds.
- Rescheduling prioritises `urgent > high > medium > low`, then earliest due date, then estimated duration.
- Slot packing uses the same deterministic slot finder as NOVA, respects the work window and applies a configurable buffer.

### 6.3 Reminder pipeline

**Scheduling:** when a task, event, assignment or exam is created or updated with a reminder offset, the service upserts a deterministic reminder keyed by target, channel and offset. Re-scheduling updates the time instead of duplicating the row.

**Worker:** `GET /api/v1/notifications/dispatch` is called by `vercel.json` every five minutes. It requires `Authorization: Bearer CRON_SECRET`, compared in constant time. Without the service-role key it returns `503 SETUP_REQUIRED`; it does not report success.

**No session:** the worker uses `createSupabaseAdminClient()` and filters every query by `user_id`. It must never use the cookie client.

**Selection:** the worker finds users with due reminders, then selects `status IN ('pending', 'queued')` with `remind_at <= now() + 1 minute`, limited per user.

**Quiet hours:** non-in-app reminders inside quiet hours are stored as `queued` and retried on the next run. In-app reminders still deliver. Quiet hours and timezone come from `user_preferences`.

**Claiming:** a row is claimed by updating it to `sent` only while its status is still pending or queued, so overlapping workers cannot send twice.

**Delivery:**

- `in_app`: no external delivery.
- `web_push`: VAPID subscriptions; `404`/`410` endpoints are removed.
- `email`: Resend; the address is read from the Supabase auth record because `profiles` has no email column.

Missing credentials produce a logged skip, not a user-facing error.

**Failure state:** a failed push or email marks the reminder `failed`. The only automatic retry path is the quiet-hours `queued` state; there is no exponential-backoff queue.

**Observability:** the response reports users, user ids, dispatched, deferred and stalled counts. A user who is due but produces no progress logs `reminder.worker_no_progress`, which catches a silent RLS or filter mismatch.

**Deployment constraint:** a hosting plan must allow five-minute cron, or an external scheduler must call the same endpoint. The endpoint contract does not change.

### 6.4 Google Calendar sync

- OAuth connection stores the provider account and encrypted tokens.
- Outbound sync pushes NIVORA events and class sessions to `target_calendar_id`, default `primary`.
- Sync records map local entities to external events and store the external id and etag to avoid duplicates.
- Inbound sync pulls external events with `source_type = 'gcal_external'` and `syncToken` where available.
- `last_synced_at` and `last_sync_error` are stored on the connection.
- Google Calendar is optional; NIVORA works without it.

**Partial:** there is no explicit two-sided conflict-resolution rule or conflict banner. The product PRD's "conflict handling" promise is **not fully verified**. The owner must decide which side wins (product question 4) before sync can be considered verified.

### 6.5 Community, chat and calls

**Friendships:** request, accept, decline/remove by deleting the row. Only `pending` and `accepted` states exist. Direct messages require an accepted friendship.

**Groups:** creator becomes owner; members join explicitly. Roles are `owner` and `member`.

**Rooms:** only teacher profiles can create a live class room. Status is `scheduled`, `live` or `ended`. Participants may add only themselves, and only while the room is open. The host can remove participants.

**Materials:** exactly one group or room target. Readable only by members or participants. URLs must be `http(s)`.

**Calls:** server-side authorization checks friendship, group membership, room participation or host status. Realtime signalling topics are private and authorized per call. Slides are host, teacher or owner controlled. If private Realtime is unavailable, the client can fall back to a same-device channel; that fallback cannot connect different devices.

**Moderation gap:** there is no block, report, mute or file-review requirement in version one (risk R2).

### 6.6 Study Library

- Accepts text-based PDFs up to 20 MB.
- Extracts text and page count, stores metadata and the extracted text.
- Generates summaries, explanations, flashcards, practice quizzes and mock exams.
- Supports difficulty and question count.
- Uses Gemini when configured; otherwise a local generator produces a structured result from the extracted text.
- Scanned PDFs are not OCR'd. The user is told to upload a text-based PDF or run OCR first.

### 6.7 Activity tracking

- Daily totals for steps, distance, active energy, resting energy, calories burned, active minutes and a step goal.
- Height, weight and step goal live on preferences.
- Steps can be counted from the device motion sensor where the browser permits it, or entered manually.
- This answers product question 6 in the current build: both manual and sensor input are supported.
- The motion sensor requires the tab to stay open and a compatible phone; manual entry is the fallback.

### 6.8 Notes and attachments

- Notes support quick, lecture, meeting, idea and project types.
- Full-text search uses a Postgres `tsvector` and GIN index.
- Notes can link to tasks, courses, projects and events.
- Attachments are capped at 10 MB and stored privately per user.
- Attachment rows are scoped by `user_id`; target ownership is a known gap (section 5.5).

---

## 7. NOVA

### 7.1 Grounding

On each turn the server builds a bounded context snapshot containing:

- the user's real local date and time;
- the IANA timezone;
- the working window;
- open tasks with priority, due date and estimate;
- today's busy blocks;
- deterministic free slots.

NOVA does not receive arbitrary database access and does not run read tools. Conversation history is loaded per conversation. Full notes and documents are not injected unconditionally.

### 7.2 Tools implemented in the current build

| Tool | Behaviour | Side effect |
| :--- | :--- | :--- |
| `create_task` | Creates a task when the user explicitly asks to add one or set a reminder. | Inserts a task and writes an `ai_actions` row for undo. |
| `schedule_plan` | Writes conflict-free time blocks when the user explicitly asks to schedule or time-block. | Inserts events/blocks and writes undoable actions. |
| `propose_schedule` | Stages a daily-plan or reschedule proposal for review. | Writes an `ai_proposals` row; no calendar change until approval. |

### 7.3 Permission matrix

| Action | Behaviour |
| :--- | :--- |
| Create a task | Execute immediately; log and allow undo. |
| Explicitly requested, conflict-free schedule | Execute immediately; log and allow undo. |
| Other schedule changes | Stage a proposal; require approval. |
| Delete records | Not exposed as a tool. |
| Mass-move commitments | Not exposed as a tool. |
| Read arbitrary tables | Not exposed; only the bounded snapshot. |

If the model returns text when a direct schedule was requested, the server schedules from the deterministic free slots itself. If Gemini is unavailable, a local deterministic assistant produces a grounded reply.

### 7.4 Approval, execution and undo

- Approval re-checks the current busy intervals, applies the operations, writes `ai_actions` rows, and marks the proposal approved.
- `POST /api/v1/ai/actions/:id/revert` deletes the task or event the action created and marks the action reverted; it refuses actions that are already reverted. The schema's `before_state` and `after_state` columns exist but the current executor does not populate them, so undo is limited to removing NOVA-created records.
- Scheduled blocks trigger Google Calendar sync in the background when a connection is active.
- The action log is the audit trail for AI-executed changes.

### 7.5 Limits, timeout and fallback

- Per-minute rate limiting.
- Atomic daily and monthly AI budgets in `0012_ai_usage.sql`.
- Configurable Gemini request timeout via `GEMINI_REQUEST_TIMEOUT_MS`.
- Deterministic local fallback when Gemini is missing, rate-limited, timed out or failing.
- Provider details are logged; clients receive safe messages.

### 7.6 Product capability versus current implementation

The product PRD lists a broader capability set than the current tool registry. The table below keeps the product intent visible without overstating the build.

| Product PRD capability | Current state | Note |
| :--- | :--- | :--- |
| Natural-language task creation | Built | `create_task`. |
| Daily planning and explicit scheduling | Built | `schedule_plan`, deterministic fallback. |
| Rescheduling proposals | Built | `propose_schedule`. |
| Conflict detection | Built | Deterministic calendar engine, not the model. |
| Streaming chat and voice input | Built | Streaming route and browser speech input. |
| Summaries | Built | Grounded replies from the context snapshot. |
| Project breakdown | Partial / not a discrete tool | No project-breakdown tool exists in the current registry. Do not claim it until implemented or handled another way. |
| Search across the user's information | Not a discrete tool | The bounded snapshot is the only read path. Confirm whether the product requires true search before launch. |
| Weekly review | Partial / not a discrete tool | No weekly-review tool exists in the current registry. |
| Prioritisation | Built | Open tasks and priorities are in the snapshot; no separate tool. |
| Reminders | Built | Task creation can set due/reminder data; reminder delivery is the worker. |

**Recommendation:** either implement the missing tools or narrow the NOVA capability statement before launch. This is the highest documentation-versus-build risk in v3.0.

### 7.7 Prompt injection and failure resilience

- External text, such as synced calendar descriptions or pasted note snippets, is treated as data, not instructions.
- NOVA only sees the server-built snapshot.
- The model never computes conflicts or free/busy overlap alone.
- Rate limits, budgets and the timeout stop runaway use.
- If Gemini returns a rate-limit or server error, times out or is not configured, the assistant degrades and the manual product remains fully usable.

---

## 8. API and frontend

### 8.1 API conventions

- Base path: `/api/v1/*` route handlers, plus React Server Components for initial page reads.
- Every endpoint validates input with Zod.
- Success: `{ "ok": true, "data": ... }`.
- Error: `{ "ok": false, "error": { "code", "message", "details?" } }`.
- Error codes: `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT_DETECTED`, `SETUP_REQUIRED`, `INTERNAL_ERROR`.
- Mutations send `Cache-Control: no-store`.
- Unknown errors are logged and returned as `INTERNAL_ERROR` without provider detail.

### 8.2 Endpoint groups

| Group | Endpoints |
| :--- | :--- |
| Dashboard | `GET /dashboard/today`, `GET /activity/today` |
| Tasks | `GET/POST /tasks`, `PATCH/DELETE /tasks/:id`, `POST /tasks/:id/complete`, `POST /tasks/:id/subtasks`, `POST /tasks/:id/time-block` |
| Labels | `GET/POST /labels`, `PATCH/DELETE /labels/:id` |
| Calendar | `GET /calendar/unified`, `POST /calendar/check-conflicts`, `GET/POST /events` |
| Academics | `/academics/sessions`, `/semesters`, `/courses`, `/courses/:id/timetable`, `/courses/:id/assignments`, `/courses/:id/exams` |
| Projects, notes, study | `/projects`, `/projects/:id/milestones`, `/notes`, `/notes/:id`, `/study/documents`, `/study/documents/:id`, `/study/generate` |
| Attachments | `GET/POST /attachments`, `GET/DELETE /attachments/:id`, `GET /attachments/:id/download` |
| Community | `/community`, `/friends`, `/friends/:id`, `/groups`, `/groups/:id`, `/rooms`, `/rooms/:id`, `/materials`, `/messages`, `/conversations`, `/calls` |
| Notifications | `GET /notifications/inbox`, `POST /notifications/push-subscribe`, `GET/POST /notifications/dispatch`, `POST /reminders/:id/dismiss` |
| Integrations | `/integrations/gcal/connect`, `/callback`, `/status`, `/sync`, `/disconnect` |
| Profile and settings | `GET/PATCH /profile`, `/settings/preferences`, `/spaces`, `/spaces/:id` |
| NOVA | `POST /ai/chat` (stream), `GET /ai/conversations`, `GET /ai/conversations/:id/messages`, `POST /ai/proposals/:id/approve`, `POST /ai/proposals/:id/reject`, `POST /ai/actions/:id/revert` |
| Health | `GET /health` reports database, AI, push and email readiness without exposing secrets |

### 8.3 Frontend and UX

- Dark theme by default with an optional light mode.
- Collapsible NOVA drawer on main screens plus a dedicated `/assistant` workspace.
- `Cmd/Ctrl + K` Quick Capture from anywhere.
- Mobile bottom bar: Command Centre, Tasks, Calendar, Academics, Community, More.
- Desktop sidebar; tablet collapsible navigation; phone bottom bar.
- FullCalendar day, week and month views with drag scheduling.
- Task list and board views.
- Settings covers profile, role, theme, timezone, work window, quiet hours, reminders, push, Google Calendar and integrations.

### 8.4 Accessibility and responsive requirements

- Semantic landmarks and labelled navigation.
- Keyboard access to Quick Capture and the NOVA surfaces.
- Focus states on interactive controls.
- Reduced-motion handling where animation is used.
- Accessibility standard is **TBD** in the product PRD; do not claim WCAG conformance until it is chosen and tested.

---

## 9. Non-functional requirements, testing and observability

### 9.1 Targets

| Metric | Target | State |
| :--- | :--- | :--- |
| Dashboard initial interactive load | `< 1.5s` p95 | TBD / not load-tested |
| Standard CRUD API latency | `< 200ms` p95 | TBD / not load-tested |
| Calendar range query (30 days) | `< 300ms` p95 | TBD / not load-tested |
| NOVA first-token latency | `< 1.5s` p95 | TBD / not load-tested |
| Reminder delivery | Within one five-minute cron interval; `>= 99.5%` success | TBD / not live-verified |
| Low-end phone on slow data | TBD | Not measured |
| Accessibility standard | TBD | Not chosen |
| Backup frequency and restore test | TBD | Not documented |
| Uptime | TBD | Not measured |

### 9.2 Verification strategy

**Unit tests (Vitest):** 21 files and 122 tests pass locally. Coverage includes:

- recurrence expansion and date/time helpers;
- conflict detection and rescheduling;
- Zod update schemas, including the Zod 4 partial-default regression;
- reminder claim/dispatch, service-role path, queued retries and auth-record email lookup;
- Google Calendar mapping and AES-256-GCM token encryption;
- community call authorization and private channel behaviour.

**Database and API integration:** the two-account RLS test is specified but **not run against a live database**. It must prove:

- user B cannot read or mutate user A's tasks, notes, courses, projects, reminders, attachments, study documents, AI data or community rows;
- direct PostgREST calls with user A's token cannot reach user B's data;
- signed-out calls are rejected;
- group and room materials are visible only to members and participants.

**AI evaluation:** deterministic orchestrator tests cover scheduling and fallback. A live golden-prompt evaluation suite is not automated.

**End-to-end:** the key journeys are manually exercised. Playwright is not implemented.

**Build health:** typecheck, lint, test, build and audit pass. `npm audit` reports zero vulnerabilities.

### 9.3 Observability

`src/lib/logger.ts` emits structured JSON lines (timestamp, level, event, service and fields) to the platform log stream. There is no external telemetry or product-analytics sink yet. The events currently logged are:

- reminders: `reminder.dispatched`, `reminder.push_failed`, `reminder.email_failed`, `reminder.email_lookup_failed`, `reminder.worker_no_progress`;
- NOVA: `nova.gemini_fallback`, `nova.conversation_start_failed`, `nova.conversation_record_failed`;
- Google Calendar: `gcal.sync_completed`, `gcal.sync_failed`, `gcal.auto_sync_skipped`;
- storage: `attachment.storage_upload_failed`, `study.storage_upload_failed`;
- study generation: `study.gemini_fallback`.

Task creation, conflict detection, proposal lifecycle and call authorization are **not** logged as dedicated events in the current build. Provider error detail stays server-side; clients receive safe messages. Add the missing lifecycle events if launch measurement needs them (gap G14).

`GET /api/v1/health` reports configuration readiness without exposing secrets.

### 9.4 Backup, restore and retention

- Backups and point-in-time recovery depend on the Supabase plan. This is **not documented or tested**.
- Account deletion, data export and retention are **not defined**. This is risk R4 and product question 3.
- Before launch, document the backup frequency, run one restore drill, and define deletion/export behaviour.

---

## 10. Build to MVP

MVP is already built. This section is the engineering plan to take the existing build through verification to a launchable MVP. It does not add features.

### 10.1 Workstreams

| # | Workstream | Work | Exit criteria | Owner |
| :-- | :--- | :--- | :--- | :--- |
| 1 | Database | Apply and confirm migrations `0001`–`0012` on the real Supabase project; run `db:verify`; compare with `setup.sql`. | Schema matches the repository; no migration errors. | TBD |
| 2 | Isolation proof | Run the two-account RLS test, direct PostgREST attempts and signed-out attempts; save as CI coverage where possible. | Users A and B are fully isolated; the test is repeatable. | TBD |
| 3 | Credentials | Set Supabase URL/key, service role, cron secret, token key, Gemini, Resend, VAPID, app URL and Google OAuth. | `/health` reports readiness; no secret is client-exposed. | TBD |
| 4 | Auth configuration | Confirm redirect URLs, rate limits, email confirmation and custom SMTP. | Cross-device sign-in, confirmation and reset work. | TBD |
| 5 | Reminder verification | Force a due reminder and a quiet-hours reminder; test push and email on a real device. | Reminder arrives with the tab closed; queued retry works. | TBD |
| 6 | NOVA verification | Test live Gemini task creation, direct scheduling, proposal, approval and undo. | All paths work; fallback works with the key removed. | TBD |
| 7 | Google Calendar | Connect, sync outbound, sync inbound, edit both sides, disconnect. | No duplicates; sync status and errors are visible; conflict rule decided. | TBD |
| 8 | Community verification | Two accounts: friend request, direct chat, group, material, call, class room, slide control. | Authorization holds; private channels work; moderation decision recorded. | TBD |
| 9 | Deployment | Confirm cron plan or external scheduler; confirm `503 SETUP_REQUIRED`; confirm headers and redirects. | Production behaves fail-closed. | TBD |
| 10 | Risk decisions | Resolve R1–R5 in the product PRD and the NOVA capability gap in section 7.6. | Owner signs off on launch scope. | Owner |

### 10.2 Launch gate

The MVP may be called launch-ready only when:

- [ ] Migrations `0001`–`0012` are confirmed in production.
- [ ] The two-account RLS test passes, including direct and signed-out attempts.
- [ ] All external credentials are set and `/health` is green.
- [ ] Reminders, email, push, Google sync and cross-device auth are verified.
- [ ] Supabase Auth redirects, rate limits and SMTP are confirmed.
- [ ] The cron plan supports the required frequency, or an external scheduler is wired.
- [ ] `503 SETUP_REQUIRED` is confirmed with configuration removed.
- [ ] Owner decisions on R1–R5 and the NOVA capability statement are recorded.

### 10.3 Rollout and rollback

- Deploy to a preview environment first; run the launch gate there.
- Keep demo mode disabled in deployed environments.
- If a migration fails, stop and fix forward with a new migration; never edit an applied file.
- If a live provider fails, the app must remain usable without it: Gemini, Google Calendar, email and push are optional.
- Rotate the service-role key after database setup and update the hosting environment.
- Back up before destructive database work and record the restore path.

### 10.4 Minimum work before any public traffic

1. RLS proof with two real accounts.
2. Account deletion and data export policy.
3. Moderation decision for Community (R2).
4. Role escalation decision (R1).
5. NOVA capability statement aligned to the actual tools.
6. Reminder retry/index fix if reminder volume is expected to grow.
7. Attachment target ownership check.
8. Backup and restore confirmation.

---

## 11. Requirements traceability

### 11.1 User stories

| Story | Implementation | State |
| :--- | :--- | :--- |
| US1 Sign up and sign in | Supabase Auth, callback route, reset flow, onboarding | Built; not live-verified |
| US2 Quick task capture | Quick Capture modal, task service, NOVA `create_task` | Built |
| US3 See my day | Dashboard aggregation, unified calendar | Built |
| US4 Timetable once | Semesters, courses, class sessions, calendar projection | Built |
| US5 Track an assignment | Assignment with canonical task; appears in course, tasks and calendar | Built |
| US6 Avoid clashes | Deterministic conflict engine and conflict API | Built |
| US7 Be reminded | Reminder scheduling, cron worker, push, email, quiet hours | Built; not live-verified |
| US8 Ask NOVA to plan | `schedule_plan` and `propose_schedule`; approve, reject, undo | Built; not live-verified |
| US9 Study from a PDF | Study Library extraction and generation with local fallback | Built; not live-verified |
| US10 Study with coursemates | Friends, groups, direct chat, calls, rooms, materials | Built; not live-verified |

### 11.2 Product risks

| Risk | Technical action |
| :--- | :--- |
| R1 role escalation | Add teacher verification or restrict host creation; add an authorization test. |
| R2 no moderation | Add block/report or disable Community at launch; define file-review policy. |
| R3 minors | Restrict launch to adults; add consent and safety controls before opening to schools. |
| R4 health data and deletion | Add privacy notice, export and deletion; document retention and NDPA advice. |
| R5 too much to verify | Launch the core first; release Community after its own verification. |

### 11.3 Open technical questions

| Product question | Technical impact | Current state |
| :--- | :--- | :--- |
| 1. Version-one statement | Scope and acceptance criteria | Awaiting owner confirmation. |
| 2. First testers | Test accounts and success targets | TBD. |
| 3. Account deletion | Foreign-key cascades, storage cleanup, message/group retention | Not defined. |
| 4. Local vs Google conflict | Sync conflict rule and banner | Not implemented; `last_sync_error` only. |
| 5. Offline/poor connection | Service worker and local queue | Not implemented; web push service worker only. |
| 6. Steps manual or automatic | Activity input | Both supported; motion sensor plus manual entry. |
| 7. Scanned PDFs | OCR pipeline | Not supported; text-based PDFs only. |
| 8. Copyrighted materials | Upload policy, takedown and moderation | Not defined. |

---

## 12. Known gaps and technical decisions

| # | Gap | Recommendation | Blocking? |
| :-- | :--- | :--- | :--- |
| G1 | Two-account RLS test not run live | Run before launch; add repeatable CI coverage. | Yes |
| G2 | No live provider verification | Verify Gemini, Resend, VAPID and Google OAuth with real credentials. | Yes |
| G3 | Teacher role self-escalation | Verify teachers or restrict room creation. | Yes (R1) |
| G4 | No Community moderation | Add block/report or defer Community. | Yes (R2) |
| G5 | No account deletion/export | Define and implement. | Yes (R4) |
| G6 | NOVA capability statement exceeds tools | Implement or narrow the claim. | Yes |
| G7 | Google conflict rule undecided | Choose local-wins, Google-wins or review-both. | Yes for sync verification |
| G8 | Attachment target ownership | Check target row belongs to the caller. | No, but recommended |
| G9 | Profile directory exposure | Restrict visibility or columns. | No, but recommended |
| G10 | Filename sanitisation | Sanitise display and download headers. | No, but recommended |
| G11 | Reminder retry/index | Add index and decide on backoff. | No, but recommended |
| G12 | Backup/restore untested | Document and run a restore drill. | Yes |
| G13 | Accessibility standard unset | Choose a standard and test. | No |
| G14 | No analytics sink | Decide whether launch measurement uses logs or an external tool. | No |
| G15 | Product PRD lists dashboard recommendations and academics revision schedules/progress; neither has a dedicated surface in the current build | Implement the surfaces or narrow the wording before launch | No, but documentation accuracy |

---

## Appendix A: Environment variables

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Browser/auth key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Worker | Server-only reminder worker. |
| `CRON_SECRET` | Worker | Authenticates cron and worker calls. |
| `TOKEN_ENCRYPTION_KEY` | Google | 32+ characters; AES-256-GCM for OAuth tokens. |
| `GEMINI_API_KEY` | Optional | Live NOVA and study generation. |
| `GEMINI_MODEL` | Optional | Model override. |
| `GEMINI_REQUEST_TIMEOUT_MS` | Optional | Gemini timeout. |
| `RESEND_API_KEY` | Email | Transactional email. |
| `REMINDER_EMAIL_FROM` | Email | Sender address. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Push | Browser push key. |
| `VAPID_PRIVATE_KEY` | Push | Server push key. |
| `VAPID_SUBJECT` | Push | Push contact subject. |
| `NEXT_PUBLIC_APP_URL` | Yes | Email and OAuth links. |
| `NEXT_PUBLIC_DEMO_MODE` | Local only | Explicit demo opt-in; disabled in production. |
| TURN variables | Optional | Calls on restrictive networks. |

## Appendix B: Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Development server. |
| `npm run build` | Production build. |
| `npm start` | Serve the production build. |
| `npm run typecheck` | TypeScript check. |
| `npm run lint` | ESLint. |
| `npm test` | Vitest. |
| `npm run db:migrate` | Apply migrations with `SUPABASE_ACCESS_TOKEN`. |
| `npm run db:verify` | Verify the applied schema. |
| `npm run db:setup:dev` | Local setup with email confirmation disabled. |

## Appendix C: Document control

- This document supersedes the v2.0 technical PRD.
- Product scope, risks and open questions are owned by `NIVORA_PRD.md` v3.0.
- Engineering claims are limited to what the repository and local checks support.
- Live-service claims remain **not verified** until the launch gate in section 10 is complete.
