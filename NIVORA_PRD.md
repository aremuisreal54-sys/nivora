# NIVORA --- Product Requirements Document (PRD)

**Document version:** 2.0 (as-built)\
**Last updated:** 13 December 2026\
**Product status:** MVP built — pre-launch hardening\
**Product category:** AI-powered Personal Productivity, Academic and
Community Platform\
**Initial platform:** Responsive Web Application (desktop, tablet, mobile)\
**Initial deployment:** Single-user production with multi-user accounts\
**Future direction:** Scalable multi-user SaaS platform

------------------------------------------------------------------------

## 1. Executive Summary

NIVORA is an AI-powered personal operating system designed to help
individuals manage their schedules, responsibilities, academic
activities, personal commitments, projects, goals, and everyday
workflows from one centralized platform.

The product combines task management, calendar scheduling, project
management, note-taking, habit tracking, reminders, and intelligent AI
assistance.

Unlike conventional productivity applications that primarily rely on
manual input and organization, NIVORA introduces an intelligent
assistant that can interpret natural language, understand user context,
recommend schedules, identify conflicts, and assist with task execution.

The initial version will be developed for a single user, with an
architecture that supports future expansion into a multi-user commercial
product.

### 1.1 Release status at a glance

The product is no longer a concept. A working application is built in
this repository, with the pre-launch hardening work committed on `main`.

| Area | Status | What exists today |
| :--- | :--- | :--- |
| Authentication and profiles | Built | Supabase email/password and magic-link auth, password reset, onboarding tour, profile and role capture |
| Dashboard | Built | Today's tasks first, commitments, deadlines, reminders, productivity review |
| Tasks | Built | List and board views, spaces, projects, labels, subtasks, recurrence, due times, reminders, time-blocking |
| Calendar | Built | Unified calendar, events, class-session projection, conflict detection, drag scheduling, time zones |
| Academics | Built | Sessions, semesters, courses, timetable, assignments, exams |
| Projects | Built | Board and list views, milestones, due dates, progress |
| Notes | Built | Quick notes, full-text search, linked records, attachments |
| Study Library | Built | PDF upload and extraction, summaries, explanations, flashcards, quizzes, exams |
| Activity tracking | Built | Daily movement tracker for steps, distance, active energy, calories |
| Community | Built | Friends, study groups, group chat, direct 1:1 chat, audio/video calls, live class rooms, shared materials, student/teacher roles |
| NOVA assistant | Built | Streaming chat, voice input, natural-language task creation, daily planning, rescheduling, proposals, approve/reject, undo |
| Reminders | Built | In-app inbox, Web Push, email, background cron worker, quiet hours |
| Google Calendar | Built | OAuth connection, two-way sync, disconnect, sync status |
| Security and delivery | Built | RLS with hardening migrations, fail-closed config, CSP and headers, AI budgets, private Realtime call topics, CI, secret scanning, Dependabot |

**Not built / deferred:** habits and routines, goals, personal records
(important dates, subscriptions, contacts), finance, and advanced
analytics. These remain Release 2 scope and are intentionally absent from
the shipped navigation.

**Launch blockers:** the live Supabase project has not been confirmed to
have every migration through `0012`; the two-account RLS test has not run
against a live database; and external credentials (Gemini quota,
`TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, email, push, optional TURN) still
need to be set in the hosting environment.

## 2. Problem Statement

People managing multiple responsibilities often rely on several
disconnected applications to organize their lives.

This creates problems such as:

-   Fragmented schedules and task lists.
-   Missed deadlines and forgotten commitments.
-   Difficulty prioritizing competing responsibilities.
-   Poor coordination between calendars, projects and tasks.
-   Inconsistent personal routines.
-   Difficulty recovering from missed or postponed activities.
-   Excessive manual effort in organizing daily activities.

Existing productivity applications provide useful individual solutions,
but users still have to perform much of the coordination themselves.

NIVORA aims to solve this by creating one connected and intelligent
productivity environment.

## 3. Product Vision

To become an intelligent personal operating system that helps
individuals understand their responsibilities, manage their time,
execute their plans and maintain control over their everyday lives.

## 4. Product Objectives

1.  Centralize personal and professional responsibilities.
2.  Provide a unified calendar and scheduling experience.
3.  Make task creation and management effortless.
4.  Support academic and project management.
5.  Automate repetitive planning activities.
6.  Introduce an AI assistant capable of managing approved workflows.
7.  Improve personal productivity through actionable insights.
8.  Establish a scalable technical foundation for future public release.

## 5. Target Users

### Initial user

A university student and emerging professional managing academic work,
tutoring, leadership responsibilities, personal projects, career
development and personal routines.

### Future user segments

-   University and secondary-school students.
-   Working professionals.
-   Entrepreneurs.
-   Freelancers.
-   Content creators.
-   Individuals managing multiple projects and commitments.

## 6. Core Product Modules

### Module 1: Dashboard / Command Centre

**Purpose:** Provide a consolidated overview of the user's life and
daily responsibilities.

**Requirements:**

-   Display current date and personalized greeting.
-   Show today's tasks.
-   Display upcoming events.
-   Show overdue tasks.
-   Display priority activities.
-   Show daily completion progress.
-   Provide quick task creation.
-   Display AI-generated daily recommendations.
-   Show upcoming deadlines and reminders.

### Module 2: Task Management

**Purpose:** Allow users to create, organize, prioritize and complete
tasks.

**Requirements:**

-   Create, edit and delete tasks.
-   Set task titles and descriptions.
-   Assign priority levels.
-   Set start dates and deadlines.
-   Add subtasks and checklists.
-   Create recurring tasks.
-   Add labels and categories.
-   Assign tasks to life spaces and projects.
-   Set reminders.
-   Track task status.
-   Support list and board views; due tasks and time blocks appear on the
    unified calendar.
-   Reschedule incomplete tasks.

**Task statuses:**

-   Inbox
-   Upcoming
-   In Progress
-   Completed
-   Cancelled

**Priority levels:**

-   Low
-   Medium
-   High
-   Urgent

### Module 3: Calendar and Scheduling

**Purpose:** Provide a unified view of all time-based commitments.

**Requirements:**

-   Daily calendar.
-   Weekly calendar.
-   Monthly calendar.
-   Create and edit events.
-   Recurring events.
-   Event reminders.
-   Time-blocking.
-   Event categories.
-   Task deadline visualization.
-   Conflict detection.
-   Drag-and-drop scheduling.
-   Time-zone support.
-   External calendar integration.

**Calendar categories:**

-   Academic
-   Personal
-   Professional
-   Meetings
-   Projects
-   Health and fitness
-   Spiritual routines

**Calendar strategy:** NIVORA maintains its own event and scheduling data
as the application's canonical record. Google Calendar is an optional
connected external calendar with two-way sync, conflict handling and a
visible connection status. The product does not depend on Google Calendar
being connected to function.

### Module 4: Academic Management

**Purpose:** Manage university activities and academic responsibilities.

**Requirements:**

-   Create academic sessions.
-   Organize semesters.
-   Add courses.
-   Add course codes and descriptions.
-   Assign lecturers and venues.
-   Create weekly class timetables.
-   Track assignments.
-   Set assignment deadlines.
-   Track examinations.
-   Create revision schedules.
-   Organize lecture notes by course.
-   Track academic progress.

Each course should have its own workspace containing:

-   Course information.
-   Timetable.
-   Assignments.
-   Study tasks.
-   Examination information.
-   Lecture notes.
-   Learning resources.

### Module 5: Project Management

**Purpose:** Organize personal, academic and professional projects.

**Requirements:**

-   Create projects.
-   Add project descriptions.
-   Set project deadlines.
-   Create milestones.
-   Add project tasks.
-   Track completion percentage.
-   Support Kanban boards.
-   Support list views.
-   Categorize projects.
-   Add notes and attachments.
-   Archive completed projects.

### Module 6: Notes and Knowledge Management

**Purpose:** Provide a centralized knowledge repository.

**Requirements:**

-   Create quick notes.
-   Create categorized notebooks.
-   Organize lecture notes.
-   Create meeting notes.
-   Save ideas.
-   Search notes.
-   Edit and archive notes.
-   Link notes to tasks, courses and projects.

### Module 7: Habits and Routines

**Status:** Deferred to Release 2.

**Purpose:** Encourage consistency in everyday activities.

**Requirements:**

-   Create habits.
-   Set daily or weekly frequency.
-   Create morning and evening routines.
-   Track completion.
-   View streaks.
-   View habit history.
-   Generate consistency reports.

### Module 8: Goals and Personal Development

**Status:** Deferred to Release 2.

**Purpose:** Help users define and monitor personal objectives.

**Requirements:**

-   Create short-term and long-term goals.
-   Set target dates.
-   Break goals into milestones.
-   Link goals to projects and tasks.
-   Track progress.
-   View completed milestones.
-   Generate progress reports.

### Module 9: Personal Information and Life Management

**Status:** Deferred to Release 2.

**Purpose:** Store and manage useful personal information.

**Requirements:**

-   Store important dates.
-   Track birthdays and anniversaries.
-   Manage personal errands.
-   Track subscriptions and renewal dates.
-   Store useful contacts.
-   Organize personal checklists.
-   Maintain important personal records.

### Module 10: AI Personal Assistant --- NOVA

**Purpose:** Provide an intelligent interface for interacting with the
entire platform.

**Requirements:**

-   Natural-language task creation.
-   Natural-language event creation.
-   Task prioritization.
-   Daily planning.
-   Weekly planning.
-   Schedule recommendations.
-   Conflict detection.
-   Task rescheduling suggestions.
-   Context-aware reminders.
-   Productivity summaries.
-   Project breakdown.
-   Conversational search across user information.
-   Workflow automation.

The assistant must use authorized application data and must not invent
events, deadlines or completed activities.

**Built behaviour:**

-   Streaming responses in the assistant workspace and voice input.
-   Deterministic tools for task creation, direct conflict-free
    scheduling, and proposed schedules that need approval.
-   Proposal cards with approve, reject and one-click undo.
-   Grounded context from real tasks, events, courses and preferences.
-   Per-minute, daily and monthly AI budgets, a request timeout, and a
    deterministic local fallback when Gemini is unavailable.

### Module 11: Community and Study Collaboration

**Status:** Built.

**Purpose:** Let coursemates study together without leaving the product.

**Requirements:**

-   Student and teacher roles captured at sign-up and editable in
    Settings.
-   Friend requests with accept, decline and remove.
-   Study groups with owner and member roles.
-   Group chat plus direct one-to-one chat inside the People tab.
-   Audio and video calls, including small group calls.
-   Live class rooms with host/teacher controls and slide presentation.
-   Shared materials linked to a group or room.
-   Server-side authorization for every call type and private Realtime
    signalling topics.

### Module 12: Study Library

**Status:** Built.

**Purpose:** Turn a student's own PDFs into study material.

**Requirements:**

-   Upload a text-based PDF up to 20 MB.
-   Extract text and store document metadata.
-   Generate summaries, explanations, flashcards, practice quizzes and
    mock exams.
-   Choose difficulty and question count.
-   Fall back to local generation when AI is not configured.

## 7. AI Assistant Capabilities

### A. Natural-language task creation

**Example:** "Remind me to complete my BME 303 assignment on Wednesday
by 5 PM."

Expected behavior:

1.  Understand the task.
2.  Identify the deadline.
3.  Identify the relevant academic space.
4.  Create the task.
5.  Confirm successful creation.

### B. Daily planning

**Example:** "Plan my day around my lectures, tutoring and project
work."

Expected behavior:

1.  Retrieve existing commitments.
2.  Identify available time.
3.  Consider task priorities and estimated durations.
4.  Generate a realistic schedule.
5.  Request approval before applying significant changes.

### C. Smart rescheduling

**Example:** "I couldn't complete yesterday's tasks. Help me rearrange
them."

Expected behavior:

1.  Retrieve incomplete tasks.
2.  Check existing calendar commitments.
3.  Identify available time.
4.  Recommend new time slots.
5.  Avoid creating scheduling conflicts.

### D. Project breakdown

**Example:** "Help me break down my new product idea into manageable
tasks."

Expected behavior:

1.  Understand the project objective.
2.  Generate suggested milestones.
3.  Create proposed tasks.
4.  Estimate durations where appropriate.
5.  Allow the user to review and approve the plan.

### E. Weekly review

**Example:** "Give me a review of my week."

Expected behavior:

1.  Summarize completed tasks.
2.  Identify overdue activities.
3.  Show upcoming deadlines.
4.  Evaluate goal progress.
5.  Suggest priorities for the next week.

## 8. AI Permissions and Autonomy

NOVA should support three permission levels:

1.  **Read:** NOVA can inspect authorized tasks, events and projects.
2.  **Recommend:** NOVA can suggest changes, plans and actions.
3.  **Execute:** NOVA can perform explicitly authorized operations.

Creating a simple task may be allowed immediately if the user has
enabled that permission. Deleting important information or moving
several calendar commitments should require confirmation.

Every AI operation should be logged, and changes should be reversible
where practical.

The initial operating mode will be **Assistant mode**: NOVA can execute
approved actions, with optional automation for explicitly authorized
routine workflows.

**As built:** NOVA never gets open read access to the database. Each turn
receives a bounded server-built snapshot of real tasks, events and free
slots. Creating a task and an explicitly requested schedule run
immediately and write an undoable `ai_actions` record. Other schedule
changes are staged as proposals that need approval. Deleting records and
mass-moving existing commitments are not exposed as tools at all.

## 9. User Experience Requirements

The interface should be:

-   Dark by default.
-   Modern and sophisticated.
-   Minimal but information-rich.
-   Responsive across desktop, tablet and mobile.
-   Easy to navigate.
-   Consistent across all modules.
-   Optimized for quick interactions.

NOVA should be accessible through both a dedicated AI workspace and an
assistant interface available throughout the application.

**As built:** dark theme by default with an optional light mode; a
collapsible NOVA drawer on every main screen plus a dedicated
`/assistant` workspace; `Cmd/Ctrl + K` Quick Capture from anywhere; and a
mobile bottom bar with Command Centre, Tasks, Calendar, Academics,
Community and More. The layout is usable down to small phone widths, and
the browser experience uses the same codebase as desktop.

## 10. Non-Functional Requirements

-   Secure authentication.
-   User-specific data isolation.
-   Responsive performance.
-   Reliable database operations.
-   Automated backups.
-   Secure API communication.
-   Proper error handling.
-   Accessibility considerations.
-   Scalable database architecture.
-   Notification reliability.
-   Privacy and user control over AI access.
-   Audit logging for AI-executed actions.

**Implemented controls:**

-   Row-level security on every user-owned table, with dedicated
    hardening migrations for community, calls and AI usage.
-   Fail-closed configuration: production without Supabase returns
    `503 SETUP_REQUIRED` instead of serving demo data.
-   Demo mode is an explicit local-only flag and is disabled in
    production builds.
-   AES-256-GCM encryption for stored OAuth tokens, with a hard failure
    when `TOKEN_ENCRYPTION_KEY` is missing.
-   Safe redirect handling, sanitized API errors, CSP, HSTS, frame
    protection, nosniff and a permissions policy.
-   Per-minute rate limits plus atomic daily and monthly AI budgets.
-   Private Realtime channels for calls, authorized per friendship,
    group, room and host role.
-   Constant-time verification of the cron secret; the reminder worker
    uses a server-only service-role client and filters by `user_id`.
-   CI on every push (typecheck, lint, tests, build, audit), secret
    scanning with Gitleaks, and Dependabot updates.

## 11. Release 1 Scope (As Built)

The first release includes:

1.  Authentication, profiles and onboarding.
2.  Dashboard / Command Centre.
3.  Task management with list and board views.
4.  Calendar, events, time-blocking and conflict detection.
5.  Recurring tasks and reminders with background delivery.
6.  Academic management.
7.  Project management.
8.  Notes and attachments.
9.  Study Library for PDFs.
10. Daily activity tracking.
11. NOVA assistant with proposals and undo.
12. Community: friends, groups, chat, calls and class rooms.
13. Google Calendar connection and two-way sync.
14. Settings, preferences, themes and Web Push.

Habits, goals, personal records, finance, advanced analytics, shared
workspaces and complex automations remain out of scope for this release.

## 12. Implemented Technical Architecture

Start with a modular monolithic architecture rather than microservices.
This reduces early engineering complexity while keeping the product
organized for future growth.

  Component          Implemented technology
  ------------------ ---------------------------------------
  Frontend           Next.js 15 App Router and React 19
  Language           TypeScript (strict)
  Styling            Tailwind CSS 4 with custom UI primitives
  Icons              Lucide React
  Backend            Next.js server functions / API routes
  Database           Supabase PostgreSQL with row-level security
  Authentication     Supabase Auth
  AI                 Google Gemini via `@google/genai`
  Calendar UI        FullCalendar
  State management   Zustand
  Validation         Zod 4
  Background jobs    Vercel Cron calling a secret-protected worker
  Hosting            Vercel

Every user-owned record includes a user identifier. Database-level access
controls are enforced with RLS, and privileged credentials stay on the
server. Background workers use a separate service-role client and must
filter by `user_id` because that client bypasses RLS.

## 13. Database Entities (Implemented)

The schema is delivered as migrations `0001`–`0012`; `supabase/setup.sql`
contains the same blocks for one-shot setup.

  Migration    Entities and changes
  ------------ ------------------------------------------------------------
  0001         profiles, user_preferences, life_spaces, projects,
               milestones, tasks, subtasks, labels, task_labels, events,
               event_exceptions, reminders, push_subscriptions,
               academic_sessions, semesters, courses, class_sessions,
               assignments, examinations, learning_resources, notebooks,
               notes, note_links, attachments, ai_conversations,
               ai_messages, ai_proposals, ai_actions,
               calendar_connections, calendar_sync_records
  0002         Runtime support: event-linked examinations, retry counters,
               and storage bucket policies
  0003         study_documents (PDF library, extracted text, status)
  0004         daily_activities plus height, weight and step goal
  0005         Community: community_friendships, community_groups,
               community_group_members, community_rooms,
               community_room_participants, community_materials,
               community_messages, profile role
  0006         API role grants (RLS still restricts rows)
  0007         Google Calendar target calendar, sync token and sync errors
  0008         Community material and membership hardening
  0009         Direct one-to-one friend chat
  0010         Friendship, group, room and material policy hardening
  0011         Private Realtime call channels
  0012         Atomic daily and monthly AI usage counters

An academic assignment is linked to its course and, where appropriate, a
task, academic life space and project. The linked task remains the
canonical status and deadline; no duplicate commitment is stored.

## 14. Key User Journeys

### Journey A: Adding a university timetable

1.  Open Academics.
2.  Select the semester.
3.  Add a course.
4.  Set lecture day, start time, end time and venue.
5.  Save the timetable.
6.  Display the lecture on the unified calendar.
7.  Configure a reminder preference.

### Journey B: Planning a day with NOVA

1.  Open the AI assistant.
2.  Ask NOVA to plan the day.
3.  NOVA retrieves existing commitments.
4.  NOVA checks available time.
5.  NOVA proposes a schedule.
6.  User approves the plan.
7.  Approved time blocks are added to the calendar.

### Journey C: Managing an assignment

1.  Open a course.
2.  Create an assignment.
3.  Add instructions and deadline.
4.  NOVA proposes subtasks and a preparation schedule.
5.  User approves the suggested breakdown.
6.  The assignment appears in the task list and calendar.
7.  Track progress until completion.

### Journey D: Recovering from an unproductive day

1.  Open the daily review.
2.  See unfinished tasks.
3.  Ask NOVA to reorganize them.
4.  NOVA checks the next available time slots.
5.  Review proposed changes.
6.  Approve the new schedule.

### Journey E: Turning a PDF into study material

1.  Open Academics → Notes → Study Library.
2.  Upload a text-based PDF.
3.  NIVORA extracts the text and stores the document.
4.  Choose summary, explanation, flashcards, quiz or exam.
5.  Set difficulty and question count.
6.  Generate and review the material; the local fallback still produces a result without AI credentials.

### Journey F: Studying with coursemates

1.  Open Community → People.
2.  Send a friend request and wait for acceptance.
3.  Chat one-to-one or create/join a study group.
4.  Share a material or start an audio/video call.
5.  A teacher can open a live class room and present slides; only accepted friends or room participants can join.
6.  Calls fall back to a same-device channel when private Realtime is unavailable.

### Journey G: A reminder arrives with the app closed

1.  Schedule a task or event reminder.
2.  Close the browser.
3.  The hosting cron calls the dispatch worker with the cron secret.
4.  The worker uses the service-role client, scoped by `user_id`, and delivers the reminder.
5.  Quiet hours defer delivery to `queued` and the next run retries it.

## 15. Success Metrics

-   Percentage of tasks completed.
-   Daily active usage.
-   Weekly active usage.
-   Number of tasks created.
-   Number of tasks completed on time.
-   Number of scheduling conflicts detected.
-   AI assistant usage.
-   Percentage of AI-proposed plans accepted.
-   Weekly review engagement.
-   User retention.
-   Reminder delivery success rate.
-   Calendar synchronization error rate.

**Delivery health metrics (current build):**

-   Typecheck, lint, unit tests, production build and dependency audit
    pass on every push.
-   21 test files and 122 tests pass.
-   `npm audit` reports zero vulnerabilities.
-   Production build succeeds without a local `.env.local`.
-   Zero raw provider or database errors returned to clients.
-   AI spend stays inside per-user daily and deployment-wide monthly
    budgets.

## 16. Product Roadmap

### Phase 1 — Foundation — **Complete**

-   Product branding.
-   Design system.
-   UI/UX design.
-   Authentication.
-   Database architecture.
-   Core navigation.

### Phase 2 — Productivity Core — **Complete**

-   Tasks.
-   Calendar.
-   Reminders.
-   Dashboard.
-   Academic management.

### Phase 3 — Personal Organization — **Complete for the released scope**

-   Projects.
-   Notes.
-   Life spaces.
-   Deferred: habits, goals and personal records.

### Phase 4 — AI Intelligence — **Complete**

-   Conversational assistant with streaming and voice input.
-   Natural-language commands.
-   Daily planning and direct scheduling.
-   Smart rescheduling.
-   Proposals, approval and undo.
-   Weekly reviews through NOVA.

### Phase 5 — Optimization — **Complete**

-   Google Calendar integration and two-way sync.
-   Web Push and email reminders.
-   Background reminder worker.
-   Mobile experience improvements.
-   Performance and security hardening.

### Phase 6 — Community — **Complete (added during build)**

-   Student and teacher roles.
-   Friends, groups and direct chat.
-   Audio/video calls and live class rooms.
-   Shared materials.

### Phase 7 — Commercial Readiness — **In progress: pre-launch**

-   Multi-user authentication and RLS.
-   Onboarding.
-   Pre-launch hardening and CI.
-   Remaining: apply migrations to the live database, run the
    two-account RLS test, configure external credentials, and enable
    hosting crons.
-   Deferred: subscription infrastructure, public analytics and support
    tooling.

## 17. Definition of MVP Success

NIVORA's first release is considered successful when a user can:

1.  Create and manage tasks.
2.  Organize responsibilities into different spaces.
3.  Manage academic courses and timetables.
4.  See important activities in one calendar.
5.  Receive reliable reminders with the app closed.
6.  Manage personal projects and notes.
7.  Ask NOVA to create and organize tasks, plan a day, reschedule work,
    and undo an approved change.
8.  Turn their own PDFs into study material.
9.  Study and communicate with coursemates through friends, groups,
    chat and calls.
10. Connect Google Calendar without making it a dependency.

**Launch is complete only when:**

-   Migrations `0001`–`0012` are applied to the production database.
-   The two-account RLS test passes for direct PostgREST and signed-out
    attempts.
-   Reminder delivery, email, push and Google Calendar sync are verified
    with real credentials.
-   Production returns `503 SETUP_REQUIRED` rather than demo data when
    configuration is missing.

## 18. Product Principles and Constraints

-   NIVORA should reduce the effort required to manage life, not create
    more administrative work.
-   The core productivity experience must work without AI.
-   AI must operate on real application data, not assumed context.
-   Important or destructive actions require appropriate user approval.
-   External integrations must fail gracefully without making core
    features unavailable.
-   Users should be able to inspect, correct and reverse AI-generated
    changes where practical.
-   Personal data must remain private and access-controlled.
-   Build for the initial personal use case without blocking future
    multi-user expansion.
-   Background workers never use the signed-in cookie client; they use a
    server-only client and scope every query by `user_id`.
-   An empty worker result when data should exist is treated as a
    failure, not a success.
-   Applied migrations are never edited; new behaviour ships as a new
    numbered migration appended to `supabase/setup.sql`.

## 19. Current Implementation and Launch Checklist

**Repository layout**

-   `src/app` — App Router pages and `/api/v1/*` route handlers.
-   `src/modules` — domain services (tasks, calendar, academics,
    projects, notes, study, activity, community, notifications,
    integrations, AI).
-   `src/components` — shell, feature UI and shared primitives.
-   `src/lib` — Supabase clients, crypto, environment, API response,
    rate limits, demo data.
-   `supabase/migrations` and `supabase/setup.sql` — schema.
-   `tests` — Vitest unit and regression tests.
-   `.github/workflows` — CI, secret scanning and Dependabot.

**External configuration still required**

| Variable / setting | Purpose |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Real Supabase project |
| `SUPABASE_SERVICE_ROLE_KEY` | Background reminder worker only |
| `CRON_SECRET` | Authenticates the cron worker |
| `TOKEN_ENCRYPTION_KEY` | 32+ character key for Google OAuth tokens |
| `GEMINI_API_KEY`, optional `GEMINI_MODEL` | Live NOVA and study generation |
| `RESEND_API_KEY`, `REMINDER_EMAIL_FROM` | Email reminders |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push |
| `NEXT_PUBLIC_APP_URL` | Links in email and OAuth callbacks |
| Optional TURN variables | Calls on restrictive networks |

**Known gaps before launch**

-   The live Supabase project must be confirmed to have every migration
    through `0012`.
-   The two-account RLS test still needs a live database.
-   Supabase Auth redirect URLs and rate limits need confirmation; the
    built-in mailer is throttled until custom SMTP is configured.
-   Vercel cron at a five-minute interval requires a plan that allows it;
    otherwise use an external scheduler.
-   Live NOVA, email, push, Google Calendar and cross-device auth need
    end-to-end verification with real credentials.

**Explicitly out of scope**

-   Payments or billing inside the app.
-   New top-level tabs or sections beyond the shipped navigation.
-   Habits, goals, personal records and advanced analytics until
    Release 2.
-   Replacing the NOVA proposal/approval/undo flow with unreviewed
    automation.

------------------------------------------------------------------------

**Final product principle:** NIVORA must reduce the effort required to
manage life, not introduce another application that the user must spend
time managing.
