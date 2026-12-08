#!/usr/bin/env node
/**
 * Applies the SQL files in supabase/migrations via the Supabase Management API.
 *
 * Usage:
 *   node scripts/apply-supabase-migrations.mjs            # apply every migration
 *   node scripts/apply-supabase-migrations.mjs --verify   # only inspect the DB
 *   node scripts/apply-supabase-migrations.mjs --only=0006_grants.sql
 *
 * Requires a Supabase personal access token (Account → Access Tokens) in either
 * the SUPABASE_ACCESS_TOKEN environment variable or .env.local. The token is
 * used only against https://api.supabase.com and is never written to disk.
 */
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const migrationsDir = path.join(root, "supabase", "migrations");
const envPath = path.join(root, ".env.local");

async function loadEnvFile() {
  try {
    const raw = await readFile(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!match) continue;
      const [, key, rawValue] = match;
      let value = rawValue.trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = value;
    }
  } catch {
    // .env.local is optional when the variables are exported by the shell.
  }
}

function fail(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

async function runQuery(ref, token, query) {
  const response = await fetch(
    `https://api.supabase.com/v1/projects/${ref}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query }),
    }
  );

  let body;
  const text = await response.text();
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  if (!response.ok) {
    const detail =
      body && typeof body === "object"
        ? body.message || body.error || JSON.stringify(body)
        : String(body);
    throw new Error(`HTTP ${response.status}: ${detail}`);
  }
  return body;
}

async function verify(ref, token) {
  const checks = [
    ["public tables", "select count(*)::int as value from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE';"],
    ["profiles rows", "select count(*)::int as value from public.profiles;"],
    ["onboarding column", "select count(*)::int as value from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'onboarding_completed';"],
    ["authenticated has profiles SELECT", "select has_table_privilege('authenticated', 'public.profiles', 'SELECT')::text as value;"],
    ["service_role has profiles SELECT", "select has_table_privilege('service_role', 'public.profiles', 'SELECT')::text as value;"],
    ["daily_activities exists", "select count(*)::int as value from information_schema.tables where table_schema = 'public' and table_name = 'daily_activities';"],
    ["community_groups exists", "select count(*)::int as value from information_schema.tables where table_schema = 'public' and table_name = 'community_groups';"],
    ["study_documents exists", "select count(*)::int as value from information_schema.tables where table_schema = 'public' and table_name = 'study_documents';"],
    ["gcal sync columns", "select count(*)::int as value from information_schema.columns where table_schema = 'public' and table_name = 'calendar_connections' and column_name = 'target_calendar_id';"],
    ["new-user trigger", "select count(*)::int as value from pg_trigger where tgname = 'on_auth_user_created';"],
  ];

  console.log("\nDatabase verification");
  console.log("---------------------");
  for (const [label, sql] of checks) {
    try {
      const rows = await runQuery(ref, token, sql);
      const value = Array.isArray(rows) && rows[0] ? rows[0].value : "?";
      console.log(`${label.padEnd(36)} ${value}`);
    } catch (error) {
      console.log(`${label.padEnd(36)} ERROR (${error.message})`);
    }
  }
}

async function management(path, token, init = {}) {
  const response = await fetch(`https://api.supabase.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });

  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  if (!response.ok) {
    const detail =
      body && typeof body === "object"
        ? body.message || body.error || JSON.stringify(body)
        : String(body);
    throw new Error(`HTTP ${response.status}: ${detail}`);
  }
  return body;
}

/**
 * Local development convenience: turning off "Confirm email" makes sign-up
 * return a session immediately, which avoids the built-in mailer's rate limit.
 * Production should keep confirmation on and use custom SMTP instead.
 */
async function setEmailConfirmation(ref, token, autoconfirm) {
  process.stdout.write(
    `email confirmation ${autoconfirm ? "off (auto-confirm)" : "on"}   `
  );
  try {
    await management(`/v1/projects/${ref}/config/auth`, token, {
      method: "PATCH",
      body: JSON.stringify({ mailer_autoconfirm: autoconfirm }),
    });
    console.log("ok");
  } catch (error) {
    // The SQL work is already done; don't fail the whole run on this.
    console.log(`skipped (${error.message})`);
    console.log(
      "  → Toggle Authentication → Providers → Email → Confirm email in the dashboard."
    );
  }
}

async function main() {
  await loadEnvFile();

  const args = process.argv.slice(2);
  const verifyOnly = args.includes("--verify");
  const autoconfirm = args.includes("--autoconfirm");
  const only = (args.find((arg) => arg.startsWith("--only=")) || "").split("=")[1];

  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const refMatch = projectUrl.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co\/?$/i);
  if (!refMatch) {
    fail(
      "NEXT_PUBLIC_SUPABASE_URL is missing or does not look like https://<ref>.supabase.co — check .env.local."
    );
  }
  const ref = refMatch[1];

  const token = (process.env.SUPABASE_ACCESS_TOKEN || "").trim();
  if (!token) {
    fail(
      [
        "A Supabase personal access token is required to run SQL remotely.",
        "",
        "Create one: https://supabase.com/dashboard/account/tokens",
        "Then either:",
        "  - add SUPABASE_ACCESS_TOKEN=sbp_... to .env.local, or",
        "  - run: $env:SUPABASE_ACCESS_TOKEN='sbp_...'; npm run db:migrate",
        "",
        "Alternatively, paste supabase/setup.sql into the Supabase SQL editor.",
      ].join("\n")
    );
  }

  if (verifyOnly) {
    await verify(ref, token);
    return;
  }

  const files = (await readdir(migrationsDir))
    .filter((name) => name.endsWith(".sql"))
    .filter((name) => (only ? name === only : true))
    .sort();

  if (files.length === 0) {
    fail(`No migration files found in ${migrationsDir}${only ? ` matching ${only}` : ""}.`);
  }

  console.log(`Project: ${ref}`);
  console.log(`Applying ${files.length} migration file(s)\n`);

  const failures = [];
  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    process.stdout.write(`${file.padEnd(32)} `);
    try {
      await runQuery(ref, token, sql);
      console.log("ok");
    } catch (error) {
      console.log("FAILED");
      failures.push({ file, error: error.message });
    }
  }

  if (failures.length > 0) {
    console.error("\nFailures:");
    for (const { file, error } of failures) {
      console.error(`- ${file}: ${error}`);
    }
  }

  await verify(ref, token);

  if (failures.length === 0 && autoconfirm) {
    console.log("");
    await setEmailConfirmation(ref, token, true);
  }

  if (failures.length > 0) process.exit(1);
}

main().catch((error) => fail(error.message));
