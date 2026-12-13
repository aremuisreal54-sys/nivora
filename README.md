# NIVORA

AI-powered personal operating system: tasks, calendar, academics, projects, notes, reminders and NOVA — built as a modular Next.js app with Supabase and an optional Gemini provider.

## Quick start

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. With no real credentials, set `NEXT_PUBLIC_DEMO_MODE=true` in `.env.local` to start in **local-demo mode** (`Alex Morgan`, `demo@nivora.app`); every screen and API is then usable out of the box. Demo mode is an explicit opt-in and is always disabled in production builds.

> Demo data is held in memory. Restarting the dev server (or a hot reload that re-evaluates the store) resets spaces, tasks, notes, and uploaded study PDFs.

## Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Development server with stale-build cleanup |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests |

Stop the dev server before running `npm run build`; the two outputs must not share `.next`.

## Enabling real accounts

Copy `.env.local` and replace the Supabase placeholders:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
```

Then apply the SQL migrations in the Supabase SQL editor, **in order**:

1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_runtime_support.sql`
3. `supabase/migrations/0003_study_library.sql`
4. `supabase/migrations/0004_activity_tracking.sql`
5. `supabase/migrations/0005_community.sql`
6. `supabase/migrations/0006_grants.sql`
7. `supabase/migrations/0007_gcal_sync.sql`
8. `supabase/migrations/0008_community_hardening.sql`
9. `supabase/migrations/0009_direct_friend_chat.sql`
10. `supabase/migrations/0010_security_hardening.sql`
11. `supabase/migrations/0011_private_call_channels.sql`
12. `supabase/migrations/0012_ai_usage.sql`

All twelve are idempotent, so re-running them after a partial setup is safe. You can also paste the combined `supabase/setup.sql` once, or run `npm run db:migrate` after adding a `SUPABASE_ACCESS_TOKEN` (Account → Access Tokens) to `.env.local`; `npm run db:verify` checks the result. For local development, `npm run db:setup:dev` also turns off “Confirm email” so new accounts sign in immediately (re-enable it with custom SMTP before production).

Restart `npm run dev` after changing `.env.local` — Next.js reads it only at server start.

Sign-in, sign-up, password reset, `?next=` redirects, and the signed-in greeting then work against Supabase Auth. Confirmation and recovery links land on `/auth/callback`, which exchanges the code for a cookie-backed session before redirecting; stray `?code=` links are forwarded there by middleware. Auth is not enforced in demo mode.

## NOVA and the Study Library

`GEMINI_API_KEY` enables live NOVA replies and richer study material. Without it, NOVA and the Study Library fall back to deterministic, source-grounded local generation, so the core experience still works.

Server-side AI budgets and timeouts protect the Gemini key: `AI_DAILY_REQUEST_LIMIT` (default 200 per user per day), `GEMINI_MONTHLY_REQUEST_LIMIT` (default 3000 deployment-wide per month), and `GEMINI_REQUEST_TIMEOUT_MS` (default 45000). Migration `0012_ai_usage.sql` makes the daily and monthly counters atomic; without it the app falls back to an in-process counter. Also set a budget/quota in Google Cloud as a second line of defence.

`POST /api/v1/ai/chat` streams Server-Sent Events (`status`, `delta`, `proposal`, `action`, `done`) when the request sends `Accept: text/event-stream`; plain JSON clients still receive the complete reply.

```dotenv
GEMINI_API_KEY=<your-gemini-key>
GEMINI_MODEL=gemini-2.5-flash
```

The **Study Library** is on the Academics page (`Academics → Notes → Study Library`). Upload a text-based PDF (up to 20 MB, notes or a textbook), select one or more documents, and ask NOVA for:

- a **summary**
- an **explanation** with headed sections
- **flashcards** you can flip
- a **practice quiz** with answer feedback
- **exam practice** mixing multiple choice and written questions

Text is extracted per page in Node using `unpdf`. Scanned/image-only PDFs need OCR first — they are rejected with a clear message. In Supabase mode the PDF is stored in the private `nivora-attachments` bucket under `{user_id}/study/...`; in demo mode it lives only in memory.

## Academics and Community

**Projects** and **Notes** now live inside the single **Academics** tab as sub-tabs (`/academics/projects` and `/academics/notes`). The old `/projects` and `/notes` URLs redirect there, so bookmarks and deep links keep working.

**Community** (`/community`) is the student and teacher layer:

- **Students** add coursemates as friends, accept or decline requests, create and join study groups, chat in group rooms, join live class rooms, and collect shared materials.
- **Teachers** do everything students can, plus host live class rooms, go live, end a room, and share class materials.
- Choose **Student** or **Teacher** at sign-up, or change it later in **Settings → Community role**.
- Demo mode ships with sample coursemates, groups, live rooms, messages, and materials. Supabase mode persists everything through migration `0005_community.sql`.

### Audio, video and live slides

- **Audio and video calls** work inside every study group and class room. Open a conversation and choose **Audio** or **Video**; camera and microphone can be toggled at any point during the call.
- **1:1 calls** are available from any friend in the People tab. Both people join the same direct channel, so no meeting code is needed.
- Calls are peer-to-peer WebRTC with a mesh for small groups. Signalling uses private Supabase Realtime topics when configured, authorised by `0011_private_call_channels.sql`, and falls back to a same-device `BroadcastChannel` when it is not, so demo mode still works across browser tabs.
- Everyone sees participant tiles, microphone/camera state and connection status. A free public STUN server handles most home networks. For restrictive networks add a TURN relay with `NEXT_PUBLIC_TURN_URL`, `NEXT_PUBLIC_TURN_USERNAME` and `NEXT_PUBLIC_TURN_CREDENTIAL`.
- **Teachers and class hosts** can present a slide deck during a live class. Build slides with a title, speaker notes and an optional image (URL or upload), then use previous/next to drive what everyone sees. Group owners can present too; students can always watch the presenter's current slide.
- Slide decks are stored in the browser per room and broadcast to everyone in the call. Decks are not uploaded to storage, so images should stay under 2 MB.
- Browser media permissions are required. If access is blocked or the prompt never resolves, the call still joins in listen-only mode and the mic and camera buttons retry access instead of failing silently.

## First-run experience and resilience

- A four-step **welcome tour** introduces the Command Centre, NOVA, Calendar/Academics/Community, and personalisation. It appears once per browser (per account when signed in) and can be replayed from **Settings → Welcome & help**.
- On phones the bottom navigation shows the five primary sections plus a **More** sheet for Life Spaces, NOVA Workspace, Settings, Quick Capture, theme and sign-out.
- Every route has a branded **loading skeleton**, a **404 page**, and an **error boundary** with retry, so a failed fetch or stale link never drops people onto an unstyled default screen.
- A **Skip to content** link, visible focus rings, `aria-current` navigation states and reduced-motion support keep the shell keyboard- and screen-reader-friendly.
- When signed in, finishing or skipping the tour stores `profiles.onboarding_completed` so it does not reappear on other devices.

## Other environment variables

| Variable | Used for |
| :--- | :--- |
| `CRON_SECRET` | Bearer secret for the reminder dispatch worker (`GET` cron and explicit `POST` calls) |
| `NEXT_PUBLIC_APP_URL` | Public app URL |
| `TOKEN_ENCRYPTION_KEY` | 32-byte hex key for stored OAuth tokens |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web Push (optional). Generate a pair with `npx web-push generate-vapid-keys`. |
| `VAPID_SUBJECT` | Web Push contact, e.g. `mailto:you@example.com` |
| `RESEND_API_KEY` | Email reminders through Resend (optional) |
| `NEXT_PUBLIC_TURN_URL`, `NEXT_PUBLIC_TURN_USERNAME`, `NEXT_PUBLIC_TURN_CREDENTIAL` | Optional TURN relay so community calls work on restrictive networks |
| `REMINDER_EMAIL_FROM` | Verified Resend sender, e.g. `NIVORA <reminders@yourdomain.com>` |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only privileged operations |

Web Push and email are optional. Without their credentials, in-app reminders still work and the Settings page explains what is missing. Never expose service-role or private keys with a `NEXT_PUBLIC_` prefix, and never commit `.env.local`.

### Background reminders

`GET /api/v1/notifications/dispatch` is the reminder worker. `vercel.json` calls it every five minutes with `Authorization: Bearer $CRON_SECRET`, so reminders fire without an open browser tab. The worker uses `SUPABASE_SERVICE_ROLE_KEY` because a scheduler has no signed-in session, and it filters every query by `user_id`. Reminders deferred by quiet hours are stored as `queued` and retried on the next run. The response lists the `user_ids` that had due reminders plus `dispatched`, `deferred`, and `stalled` counts.

Email delivery reads the recipient address from the Supabase auth record, since `public.profiles` intentionally has no email column. Set both `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` in the hosting environment; without the service-role key the worker returns `503 SETUP_REQUIRED` instead of silently dispatching nothing.

## Feature map

- **Dashboard** — today's commitments, deadlines, upcoming responsibilities, productivity review, reminders
- **Tasks** — spaces, projects, labels, subtasks, recurrence, due times, reminders
- **Calendar** — unified events, class sessions, time-blocking, conflict detection
- **Academics** — academic sessions, semesters, courses, timetable, assignments, exams; sub-tabs for Projects and Notes (with PDF Study Library)
- **Projects** — Board/List views, projects, milestones with due dates (inside Academics)
- **Notes** — quick notes, full-text search, linked records, attachments, PDF Study Library (inside Academics)
- **Community** — coursemate friends, study groups, group chat, 1:1/group audio and video calls, live class rooms with teacher slide presentation and camera, shared materials, role-aware student and teacher tools
- **Life Spaces** — organize every module by area of life, with a live daily movement tracker for steps, distance, active energy, and estimated calories
- **NOVA** — streaming natural-language task creation, daily planning, proposals with approve/reject and undo, voice input
- **Settings** — profile, scheduling window, appearance (light/dark with persistence), Web Push
- **Reminders** — in-app inbox, Web Push and email delivery when configured

## Troubleshooting

- **Stale `.next` runtime errors** (for example `_webpack_modules_` on `/_not-found`): stop the dev server, delete `.next` and `node_modules/.cache`, then run `npm run dev` again.
- **Login says "Setup required":** add real Supabase credentials (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`), or set `NEXT_PUBLIC_DEMO_MODE=true` for local development only. Demo mode is ignored in production.
- **Auth still shows demo mode:** confirm both Supabase variables are real (not placeholders), apply the migrations, and restart the server.
- **Study generation says "Local study mode":** add a real `GEMINI_API_KEY` and restart; the local fallback is intentional, not an error.
- **Web push does nothing:** set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`, restart, then enable push in Settings. Browsers require HTTPS outside `localhost`.
- **Email reminders do nothing:** set `RESEND_API_KEY` and a verified `REMINDER_EMAIL_FROM`, then restart. The health endpoint reports `emailRemindersConfigured`.
- **"study library table is missing":** apply `supabase/migrations/0003_study_library.sql` after `0001` and `0002`.
- **"activity table is missing":** apply `supabase/migrations/0004_activity_tracking.sql` after `0001`–`0003`.
- **Community says "Database setup required":** apply `supabase/migrations/0005_community.sql` (or `supabase/setup.sql`) after `0001`–`0004`, then restart the server.
- **Google Calendar sync fails after connecting:** apply `supabase/migrations/0007_gcal_sync.sql` (or re-run `supabase/setup.sql`), then reconnect.
- **`permission denied for table …` after signing in:** the API roles have no table grants. Run `supabase/migrations/0006_grants.sql` (or the combined `supabase/setup.sql`). RLS still limits each user to their own rows; grants only let PostgREST reach the tables.
- **Sign-up returns "email rate limit exceeded":** Supabase's built-in mailer is throttled. For local development, open **Authentication → Providers → Email** and turn off **Confirm email**; for production, configure custom SMTP (for example Resend). The login screen detects the 429 and shows this hint.
- **Confirmation link opens the login page or says it expired:** open the newest link in the same browser that signed up (the PKCE verifier is stored there), and add `http://localhost:3000/**` under **Authentication → URL Configuration → Redirect URLs**. The app forwards stray `?code=` links to `/auth/callback`.
- **Password reset:** the emailed link now opens `/reset-password`, where the new password is saved before returning to the workspace.
- **Signed-in greeting shows "there":** the profile could not be loaded, usually because of the missing grants above. Apply `0006_grants.sql` and reload.
- **Only teachers can create class rooms:** switch the signed-in profile to **Teacher** in Settings → Community role, or choose Teacher at sign-up.
- **Live step counting does not start:** motion sensors are only exposed to secure pages on supported phones. Use `localhost` or HTTPS, grant Motion & Orientation access, keep the tab open, or add steps manually.
