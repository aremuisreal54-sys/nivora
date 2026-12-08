"use client";

import type { DatabaseStatus } from "@/lib/supabase/errors";

let pending: Promise<DatabaseStatus | null> | null = null;

/**
 * One shared readiness lookup so the shell, notification bell, and any future
 * panels do not each probe the database on every page load.
 *
 * Inconclusive results (e.g. "unknown" before the auth session is hydrated) are
 * not cached, so the next call can retry once auth or the database is ready.
 */
export function getClientDatabaseStatus(): Promise<DatabaseStatus | null> {
  if (!pending) {
    pending = fetch("/api/v1/health", { cache: "no-store" })
      .then((response) => response.json())
      .then((payload) =>
        payload?.ok ? ((payload.data?.database ?? null) as DatabaseStatus | null) : null
      )
      .then((status) => {
        if (status !== "demo" && status !== "ready" && status !== "not_ready") {
          pending = null;
        }
        return status;
      })
      .catch(() => {
        pending = null;
        return null;
      });
  }
  return pending;
}
