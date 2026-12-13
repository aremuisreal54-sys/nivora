# NIVORA: Product Requirements Document

**Version:** 3.0 (draft for owner approval) · **Date:** 13 December 2026
**Stage:** MVP built, pre-launch · **Platform:** Responsive web (desktop, tablet, mobile)
**Basis:** PRD v2.0. Build status is carried over from that document and was spot-checked against the repository while the v3.0 technical PRD was drafted.

> **NIVORA: your schedule, studies and tasks, organised in one place.**

> **Version one statement (PROPOSED, not yet confirmed):** Version one helps **a university student juggling coursework and other commitments** to **see what needs doing and not miss it**. It does **tasks, a unified calendar, academic tracking, reminders and NOVA-assisted planning**. It doesn't do **habits, goals, finance or billing** yet. It works if **[TBD: see section 13]**.

---

## 1. Summary

NIVORA is an AI-assisted productivity and study platform. It brings tasks, calendar, coursework, projects and notes together, and its assistant, NOVA, turns plain-language requests into tasks and schedules that the user controls. Students can also study together through groups, chat, calls and class rooms.

## 2. Problem

People managing several responsibilities rely on disconnected apps. As a result:

- Schedules and task lists are fragmented.
- Deadlines and commitments get missed.
- Priorities compete with no clear order.
- Recovering from a postponed or unproductive day is manual work.

Existing tools solve parts of this, but the user still does the coordination.

## 3. Users and roles

**Primary user (version one):** a university student and emerging professional handling academics, tutoring, leadership, personal projects and routines.

**Later segments:** secondary-school students, working professionals, entrepreneurs, freelancers, content creators.

| Role | Can | Cannot |
| :--- | :--- | :--- |
| Student | Manage own data; add friends; join groups and rooms; chat and call | See another user's private data |
| Teacher | All of the above, plus host live rooms and present slides | See students' private tasks, calendar or notes |
| Group owner | Manage their study group | Manage other groups |
| NOVA | Read a bounded snapshot; create tasks; schedule on explicit request; propose changes | Delete records; mass-move commitments; read the database freely |
| Reminder worker | Deliver due reminders, scoped by `user_id` | Act as a signed-in user |

Role is chosen at sign-up and can be edited in Settings (see risk R1).

## 4. Scope

### 4.1 Core (the product's main promise)

1. **Accounts:** email/password and magic link, password reset, onboarding, profile.
2. **Tasks and calendar:** one view of everything with a date.
3. **Academics:** sessions, semesters, courses, timetable, assignments, exams.
4. **Reminders:** delivered even when the app is closed.
5. **NOVA:** create, plan and reschedule, with approval and undo.

### 4.2 Supporting (built)

Dashboard, projects, notes and attachments, Study Library, activity tracking, Google Calendar sync, settings and themes.

### 4.3 Community (built)

Friends, study groups, group and 1:1 chat, audio/video calls, live class rooms, shared materials.

### 4.4 Not in version one

- Habits and routines, goals: Release 2.
- Personal records (birthdays, subscriptions, contacts, errands): Release 2.
- Finance, advanced analytics, shared workspaces, complex automations: later.
- Payments and billing: out of scope.
- New top-level navigation sections: out of scope.

## 5. User stories and acceptance criteria

| # | As a student, I want to… | Done when |
| :-- | :--- | :--- |
| US1 | sign up and sign in | I can register, sign in by password or magic link, reset my password and finish onboarding |
| US2 | capture a task quickly | `Cmd/Ctrl + K` or NOVA creates it and it appears in my list |
| US3 | see my day | The dashboard shows today's tasks, events, overdue items and deadlines |
| US4 | add my timetable once | Saved class sessions appear on the unified calendar |
| US5 | track an assignment | It shows in the course, task list and calendar, with one status and deadline |
| US6 | avoid clashes | Overlapping commitments are flagged |
| US7 | be reminded | A due reminder arrives with the browser closed, outside quiet hours |
| US8 | ask NOVA to plan my day | I see a proposal and can approve, reject or undo it |
| US9 | study from my PDF | I upload a text-based PDF and get a summary, flashcards, quiz or exam |
| US10 | study with coursemates | After a friend request is accepted, we can chat and call |

## 6. Key flows

**Add a timetable:** Academics → semester → add course → set day, time, venue → save → appears on calendar → set reminder.

**Plan a day:** Open NOVA → ask → NOVA reads commitments and free time → proposes → user approves → time blocks added.
*If Gemini is unavailable:* a deterministic local fallback responds.

**Manage an assignment:** Open course → create with instructions and deadline → NOVA proposes subtasks and preparation time → approve → track to completion.

**Recover a missed day:** Review unfinished tasks → ask NOVA to reorganise → review changes → approve.

**PDF to study material:** Academics → Notes → Study Library → upload → text extracted → choose type, difficulty, question count → review.
*If AI is not configured:* local generation is used.

**Study together:** Community → People → friend request → accepted → chat, join a group, share material or call. Teachers can open a live room.
*If private Realtime is unavailable:* calls fall back to a same-device channel, which cannot connect people on different devices.

**Reminder with app closed:** Cron calls the secured worker → worker sends, scoped by `user_id` → quiet hours defer to `queued` → next run retries.

## 7. Functional requirements

**Tasks:** create, edit, delete; description, dates, subtasks, checklists, recurrence, labels, spaces, projects, reminders; list and board views; rescheduling.
Statuses: Inbox, Upcoming, In Progress, Completed, Cancelled. Priorities: Low, Medium, High, Urgent.

**Calendar:** day, week, month; events, recurrence, reminders, time-blocking, deadline display, conflict detection, drag-and-drop, time zones. Categories: Academic, Personal, Professional, Meetings, Projects, Health and fitness, Spiritual routines.
NIVORA's data is the canonical record. Google Calendar is optional, with two-way sync, conflict handling and visible status.

**Academics:** each course has its own workspace with information, timetable, assignments, study tasks, exams, lecture notes and resources. Also lecturers, venues, revision schedules and progress.

**Dashboard:** date and greeting, today's tasks first, events, overdue and priority items, completion progress, quick add, recommendations, deadlines.

**Projects:** descriptions, deadlines, milestones, tasks, progress, Kanban and list, categories, notes, attachments, archive.

**Notes:** quick notes, notebooks, lecture and meeting notes, ideas, full-text search, edit, archive, links to tasks, courses and projects.

**Study Library:** text-based PDF up to 20 MB; text and metadata stored; summaries, explanations, flashcards, quizzes, mock exams.

**Activity tracking:** steps, distance, active energy, calories, step goal; height and weight stored.

**Community:** as in 4.3, with server-side authorisation for every call type and private signalling topics.

## 8. NOVA: behaviour and permissions

**Capabilities:** natural-language task and event creation, prioritisation, daily and weekly planning, rescheduling, conflict detection, project breakdown, reminders, summaries, search across the user's information, weekly review (completed, overdue, upcoming, next priorities). Streaming chat and voice input.

**Permission levels:** Read, Recommend, Execute.

| Action | Behaviour |
| :--- | :--- |
| Create a task | Runs immediately; logged and undoable |
| Explicitly requested, conflict-free schedule | Runs immediately; logged and undoable |
| Other schedule changes | Proposal; needs approval |
| Delete records or mass-move commitments | Not available to NOVA |

**Grounding:** each turn gets a server-built snapshot of real tasks, events, courses, preferences and free slots. NOVA must not invent events, deadlines or completed work.
**Limits:** per-minute, daily and monthly AI budgets; request timeout; local fallback.

## 9. Rules and edge cases

- The core product works without AI and without Google Calendar.
- An assignment's linked task holds the only status and deadline.
- Missing production configuration returns `503 SETUP_REQUIRED`, never demo data.
- Demo mode is local only and disabled in production.
- An empty worker result when data should exist counts as a failure.
- Applied migrations are never edited.
- Undefined behaviour is listed in section 15.

## 10. Data

| Area | Stored |
| :--- | :--- |
| Identity | Profiles, role, preferences, push subscriptions |
| Planning | Life spaces, projects, milestones, tasks, subtasks, labels, events, reminders |
| Academics | Sessions, semesters, courses, classes, assignments, exams, resources |
| Knowledge | Notebooks, notes, links, attachments, study documents |
| AI | Conversations, messages, proposals, actions, usage counters |
| Integrations | Encrypted calendar connections, sync records |
| Health-related | Daily activity, height, weight |
| Community | Friendships, groups, members, rooms, participants, materials, messages |

Every user-owned record carries a user identifier and is protected by row-level security (RLS, database rules that limit which rows each person can access).

**Migrations:** `0001` core schema · `0002` runtime support and storage policies · `0003` study documents · `0004` activity · `0005` community · `0006` API grants · `0007` calendar sync fields · `0008` material and membership hardening · `0009` direct chat · `0010` community policy hardening · `0011` private call channels · `0012` atomic AI usage counters. Mirrored in `supabase/setup.sql`.

## 11. Architecture

Modular monolith.

| Layer | Technology |
| :--- | :--- |
| Frontend | Next.js 15 App Router, React 19, TypeScript (strict) |
| UI | Tailwind CSS 4, custom primitives, Lucide, FullCalendar |
| State and validation | Zustand, Zod 4 |
| Backend | Next.js server functions and `/api/v1/*` routes |
| Data and auth | Supabase PostgreSQL with RLS, Supabase Auth |
| AI | Google Gemini via `@google/genai` |
| Jobs and hosting | Vercel Cron, Vercel |

**Layout:** `src/app`, `src/modules`, `src/components`, `src/lib`, `supabase/migrations`, `tests`, `.github/workflows`.

**Environment:**

| Variable | Purpose |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase project |
| `SUPABASE_SERVICE_ROLE_KEY` | Reminder worker only; server only |
| `CRON_SECRET` | Authenticates cron |
| `TOKEN_ENCRYPTION_KEY` | 32+ characters; encrypts OAuth tokens |
| `GEMINI_API_KEY`, `GEMINI_MODEL` (optional) | NOVA and study generation |
| `RESEND_API_KEY`, `REMINDER_EMAIL_FROM` | Email reminders |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push |
| `NEXT_PUBLIC_APP_URL` | Email and OAuth links |
| TURN variables (optional) | Calls on restrictive networks |

## 12. Experience and non-functional requirements

**Design:** dark by default with light mode; minimal, information-rich, consistent. NOVA drawer on main screens plus `/assistant`. Mobile bottom bar: Command Centre, Tasks, Calendar, Academics, Community, More.

**Security (reported implemented):** RLS with hardening migrations; fail-closed configuration; AES-256-GCM token encryption; safe redirects and sanitised errors; CSP, HSTS, frame protection, nosniff, permissions policy; rate limits and atomic AI budgets; private call channels; constant-time cron secret check; CI, Gitleaks, Dependabot.

**Also required:** reliable operations, automated backups, error handling, accessibility, audit log of AI actions, user control over AI access.

**Targets TBD:** page load on a low-end phone and slow data; accessibility standard; backup frequency and restore test; uptime.

## 13. Success measures

| Measure | Target |
| :--- | :--- |
| Weekly active use after first week | TBD |
| Tasks completed on time | TBD |
| Reminder delivery success | TBD |
| AI proposals accepted | TBD |
| Calendar sync error rate | TBD |
| Return rate after four weeks | TBD |

Also track daily active use, tasks created, conflicts detected and weekly reviews. How these will be measured is TBD, since advanced analytics is deferred.

**Engineering health (re-confirmed 13 December 2026):** 21 test files and 122 tests pass; typecheck, lint, build and audit pass; zero known `npm audit` vulnerabilities.

## 14. Release status and launch gate

| Status | Meaning |
| :--- | :--- |
| Built | Code exists |
| Verified | Tested against real services |

All modules in 4.1–4.3 are **Built**. Live NOVA, email, push, Google Calendar, cross-device auth and database isolation are **not yet Verified**.

**Launch checklist**

- [ ] Apply and confirm migrations `0001`–`0012` in production.
- [ ] Pass the two-account RLS test, including direct PostgREST and signed-out attempts.
- [ ] Set all external credentials.
- [ ] Verify reminders, email, push, Google sync and cross-device sign-in.
- [ ] Confirm Supabase Auth redirect URLs, rate limits and custom SMTP.
- [ ] Confirm the hosting plan allows five-minute cron, or use an external scheduler.
- [ ] Confirm `503 SETUP_REQUIRED` behaviour.

## 15. Open questions and risks

### Recommended before launch (awaiting owner decision)

| ID | Risk | Recommendation |
| :-- | :--- | :--- |
| R1 | Role is editable in Settings, so a student may be able to make themselves a teacher and gain host controls | Verify teachers, or limit host rights to the room creator |
| R2 | No block, report or moderation requirement for chat, calls and shared files | Add block and report, or switch Community off at launch |
| R3 | Secondary-school users may be under 18, with chat and calls | Limit launch to adults until consent and safety controls exist |
| R4 | Height, weight and activity data with no privacy notice, export or account deletion stated | Add all three; get advice on Nigeria Data Protection Act 2023 duties |
| R5 | Too many modules to verify at once | Launch the core first; release Community after its own test |

### Questions

1. Is the version one statement correct? Blocks: scope.
2. Who are the first real testers, and how many? Blocks: success targets.
3. What happens to groups, messages and files when an account is deleted? Blocks: launch.
4. When local and Google edits conflict, which wins? Blocks: sync verification.
5. Should the app work offline or on poor connections? Blocks: nothing yet.
6. Are steps entered manually or captured automatically? Blocks: activity tracking copy.
7. Are scanned PDFs needed, or only text-based ones? Blocks: nothing yet.
8. Can shared materials include copyrighted course texts, and who removes them? Blocks: Community launch.

## 16. Roadmap

| Stage | Content |
| :--- | :--- |
| Done (built) | Foundation, productivity core, projects and notes, NOVA, integrations, Community |
| Now | Launch gate (section 14) and agreed risk fixes |
| Next | Trial with real users; measure section 13 |
| Release 2 | Habits, goals, personal records |
| Later | Finance, analytics, shared workspaces, automations, subscriptions, support tooling |

---

**Product principle:** NIVORA must reduce the effort of managing life, not add another thing to manage.
