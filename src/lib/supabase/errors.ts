/**
 * PostgREST/Supabase errors that mean the project is reachable but the database
 * schema or role grants have not been provisioned yet (or were wiped).
 */
export interface SupabaseLikeError {
  code?: string | null;
  message?: string | null;
}

export type DatabaseStatus = "demo" | "ready" | "not_ready" | "unknown";

const UNPROVISIONED_CODES = new Set(["42501", "42P01", "PGRST205"]);

export const DATABASE_SETUP_MESSAGE =
  "Supabase is connected, but the NIVORA tables and grants are not set up yet. Run supabase/setup.sql in the Supabase SQL editor, then reload.";

export function isDatabaseUnavailable(
  error: SupabaseLikeError | null | undefined
): boolean {
  if (!error) return false;
  if (error.code && UNPROVISIONED_CODES.has(error.code)) return true;

  const message = error.message ?? "";
  return (
    /permission denied for (table|schema|relation)/i.test(message) ||
    /relation ".*" does not exist/i.test(message) ||
    /could not find the table/i.test(message) ||
    /schema cache/i.test(message)
  );
}

/** Works for thrown Error objects, PostgREST error shapes, and plain strings. */
export function isDatabaseUnavailableError(error: unknown): boolean {
  if (error instanceof Error) {
    const withCode = error as Error & SupabaseLikeError;
    if (isDatabaseUnavailable({ code: withCode.code, message: error.message })) {
      return true;
    }
    const cause = (error as { cause?: unknown }).cause;
    return cause && cause !== error ? isDatabaseUnavailableError(cause) : false;
  }
  if (typeof error === "string") {
    return isDatabaseUnavailable({ message: error });
  }
  if (error && typeof error === "object") {
    return isDatabaseUnavailable(error as SupabaseLikeError);
  }
  return false;
}
