# NIVORA agent rules

## Security and data access

- Never use `createSupabaseServerClient()` (the signed-in cookie client) in a cron, worker, webhook, or any code path that runs without a browser session. Use `createSupabaseAdminClient()` and filter every query by `user_id`; the service-role key bypasses row-level security.
- Every new table or storage bucket needs row-level security, explicit policies, and an access test. A database change is not done until a two-account test covers user A, user B, direct PostgREST calls, and signed-out calls.
- Treat an empty result as a failure when data should exist. Never hide errors with empty `catch` blocks or by returning `[]`; log the provider detail server-side and fail closed.
- Never put raw database, storage, OAuth, or provider error messages in API responses. Use the safe error helpers and log the detail.
- Keep the service-role key server-only. Never expose it, or any private key, with a `NEXT_PUBLIC_` prefix.

## Database migrations

- Never edit an applied migration. Add a new numbered file in `supabase/migrations/`, append the same SQL to `supabase/setup.sql`, and add it to the migration list in `README.md`.
- Migrations must be safe to run more than once (`IF NOT EXISTS`, `DROP ... IF EXISTS`, guarded constraints).
- A database built from `supabase/setup.sql` must match one built by running the migrations in order.

## Demo and production

- Demo mode exists only for local or unconfigured development and requires `NEXT_PUBLIC_DEMO_MODE=true`. It is disabled when `NODE_ENV=production` and must never be enabled in a deployed environment.
- Production without Supabase configuration returns `503 SETUP_REQUIRED` or redirects to `/login`; it must never fall back to a shared demo identity.
- Do not add new top-level tabs or sections. Extend an existing surface such as People, Settings, or NOVA Workspace.
- Preserve the NOVA proposal, approval, and undo flow. Do not introduce payments inside the app.

## Before committing

- Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm audit`.
- Keep one finding or fix per commit, and include a regression test when fixing a bug.
- Do not commit `.env.local`, access tokens, keys, or generated build output.
