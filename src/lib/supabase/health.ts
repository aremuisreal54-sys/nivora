import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  isDatabaseUnavailable,
  type DatabaseStatus,
} from "@/lib/supabase/errors";

export type { DatabaseStatus } from "@/lib/supabase/errors";

/**
 * Cheap readiness probe for the app shell and Settings.
 *
 * Auth can work while the database is still empty: a fresh Supabase project
 * has no NIVORA tables or API grants. Checking the two foundational tables
 * lets the UI explain what to run instead of showing raw permission errors.
 */
export async function getDatabaseStatus(): Promise<DatabaseStatus> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return "demo";

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "unknown";

  const results = await Promise.all([
    supabase.from("profiles").select("id").eq("id", user.id).limit(1),
    supabase.from("tasks").select("id").eq("user_id", user.id).limit(1),
  ]);

  if (results.some((result) => isDatabaseUnavailable(result.error))) {
    return "not_ready";
  }
  if (results.some((result) => result.error)) {
    return "unknown";
  }
  return "ready";
}
