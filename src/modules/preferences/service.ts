import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { demoPreferences, type UserPreferencesRecord } from "@/lib/demo-data";
import { dayBoundsUtc, zonedWallTimeToUtc } from "@/lib/date";

const timeValue = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Use HH:mm or HH:mm:ss");

export const updatePreferencesSchema = z.object({
  theme: z.enum(["dark", "light"]).optional(),
  week_starts_on: z.number().int().min(0).max(6).optional(),
  work_day_start: timeValue.optional(),
  work_day_end: timeValue.optional(),
  default_reminder_minutes: z.number().int().min(0).max(1440).optional(),
  nova_mode: z.enum(["assistant", "manual"]).optional(),
  nova_auto_create_simple_tasks: z.boolean().optional(),
  nova_auto_reschedule: z.boolean().optional(),
  quiet_hours_start: timeValue.nullable().optional(),
  quiet_hours_end: timeValue.nullable().optional(),
  timezone: z.string().min(1).max(64).optional(),
  height_cm: z.number().min(100).max(250).nullable().optional(),
  weight_kg: z.number().min(25).max(300).nullable().optional(),
  daily_step_goal: z.number().int().min(1_000).max(100_000).optional(),
});

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;

export async function getUserPreferences(
  userId: string,
  db?: SupabaseClient
): Promise<UserPreferencesRecord> {
  const supabase = db ?? (await createSupabaseServerClient());
  if (!supabase) return { ...demoPreferences, user_id: userId };

  const selection =
    "user_id, theme, week_starts_on, work_day_start, work_day_end, default_reminder_minutes, nova_mode, nova_auto_create_simple_tasks, nova_auto_reschedule, quiet_hours_start, quiet_hours_end, height_cm, weight_kg, daily_step_goal";
  let result = await supabase
    .from("user_preferences")
    .select(selection)
    .eq("user_id", userId)
    .maybeSingle();

  // Keep the rest of the app usable if migration 0004 has not been applied yet.
  if (result.error?.code === "42703") {
    result = await supabase
      .from("user_preferences")
      .select(
        "user_id, theme, week_starts_on, work_day_start, work_day_end, default_reminder_minutes, nova_mode, nova_auto_create_simple_tasks, nova_auto_reschedule, quiet_hours_start, quiet_hours_end"
      )
      .eq("user_id", userId)
      .maybeSingle();
  }

  const { data, error } = result;
  if (error) throw new Error(error.message);

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .maybeSingle();

  const row = (data ?? {}) as Partial<UserPreferencesRecord>;
  return {
    user_id: userId,
    theme: (row.theme as "dark" | "light") ?? "dark",
    week_starts_on: Number(row.week_starts_on ?? 1),
    work_day_start: row.work_day_start ?? "08:00:00",
    work_day_end: row.work_day_end ?? "21:00:00",
    default_reminder_minutes: Number(row.default_reminder_minutes ?? 15),
    nova_mode: (row.nova_mode as "assistant" | "manual") ?? "assistant",
    nova_auto_create_simple_tasks: row.nova_auto_create_simple_tasks ?? true,
    nova_auto_reschedule: row.nova_auto_reschedule ?? false,
    quiet_hours_start: row.quiet_hours_start ?? null,
    quiet_hours_end: row.quiet_hours_end ?? null,
    timezone: profile?.timezone ?? "UTC",
    height_cm: row.height_cm == null ? null : Number(row.height_cm),
    weight_kg: row.weight_kg == null ? null : Number(row.weight_kg),
    daily_step_goal: Number(row.daily_step_goal ?? 8_000),
  };
}

export async function updateUserPreferences(
  userId: string,
  input: UpdatePreferencesInput
): Promise<UserPreferencesRecord> {
  const { timezone, ...preferenceColumns } = input;
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    Object.assign(demoPreferences, preferenceColumns, {
      ...(timezone ? { timezone } : {}),
      user_id: userId,
    });
    return { ...demoPreferences };
  }

  if (Object.keys(preferenceColumns).length > 0) {
    const { error } = await supabase
      .from("user_preferences")
      .update(preferenceColumns)
      .eq("user_id", userId);
    if (error?.code === "42703") {
      throw new Error(
        "Movement profile fields are missing. Run supabase/migrations/0004_activity_tracking.sql, then save again."
      );
    }
    if (error) throw new Error(error.message);
  }
  if (timezone) {
    const { error } = await supabase
      .from("profiles")
      .update({ timezone })
      .eq("id", userId);
    if (error) throw new Error(error.message);
  }

  return getUserPreferences(userId);
}

/** UTC bounds for a user's configured work window on a given local calendar date. */
export async function getWorkWindow(
  userId: string,
  dateKey?: string
): Promise<{ start_at: string; end_at: string; timeZone: string }> {
  const preferences = await getUserPreferences(userId);
  const key =
    dateKey ??
    new Intl.DateTimeFormat("en-CA", {
      timeZone: preferences.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

  const day = dayBoundsUtc(key, preferences.timezone);
  const start_at = zonedWallTimeToUtc(
    key,
    preferences.work_day_start.slice(0, 5),
    preferences.timezone
  );
  const endAtRaw = zonedWallTimeToUtc(
    key,
    preferences.work_day_end.slice(0, 5),
    preferences.timezone
  );
  const end_at =
    new Date(endAtRaw).getTime() <= new Date(start_at).getTime() ? day.end_at : endAtRaw;

  return { start_at, end_at, timeZone: preferences.timezone };
}
