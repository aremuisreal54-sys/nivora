import { createSupabaseServerClient } from "@/lib/supabase/server";
import { addDaysToDateKey, dateKeyFromInstant } from "@/lib/date";
import {
  demoDailyActivities,
  type UserPreferencesRecord,
} from "@/lib/demo-data";
import { getUserPreferences } from "@/modules/preferences/service";
import {
  computeActivityTotals,
  elapsedHoursForDate,
  type UpdateDailyActivityInput,
} from "./schema";
import type {
  ActivityHistoryPoint,
  ActivityOverview,
  ActivityProfile,
  DailyActivityRecord,
  DailyActivitySummary,
} from "./types";

const ACTIVITY_SELECT =
  "id, user_id, activity_date, steps, distance_meters, active_energy_kcal, resting_energy_kcal, calories_burned_kcal, active_minutes, goal_steps, source, created_at, updated_at";

function activityProfile(preferences: UserPreferencesRecord): ActivityProfile {
  return {
    weight_kg: preferences.weight_kg,
    height_cm: preferences.height_cm,
    daily_step_goal: preferences.daily_step_goal,
    timezone: preferences.timezone,
  };
}

function emptyRecord(userId: string, date: string): DailyActivityRecord {
  const stamp = new Date().toISOString();
  return {
    id: `activity-${userId}-${date}`,
    user_id: userId,
    activity_date: date,
    steps: 0,
    distance_meters: 0,
    active_energy_kcal: 0,
    resting_energy_kcal: 0,
    calories_burned_kcal: 0,
    active_minutes: 0,
    goal_steps: 8000,
    source: "manual",
    created_at: stamp,
    updated_at: stamp,
  };
}

function summarize(
  record: DailyActivityRecord,
  profile: ActivityProfile,
  now = new Date()
): DailyActivitySummary {
  const totals = computeActivityTotals({
    steps: record.steps,
    weightKg: profile.weight_kg ?? undefined,
    heightCm: profile.height_cm ?? undefined,
    goalSteps: profile.daily_step_goal,
    elapsedHours: elapsedHoursForDate(record.activity_date, profile.timezone, now),
  });

  return { ...record, ...totals };
}

function toHistoryPoint(activity: DailyActivitySummary): ActivityHistoryPoint {
  return {
    date: activity.activity_date,
    steps: activity.steps,
    active_energy_kcal: activity.active_energy_kcal,
    calories_burned_kcal: activity.calories_burned_kcal,
    goal_steps: activity.goal_steps,
  };
}

async function getRecord(
  userId: string,
  date: string
): Promise<DailyActivityRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return (
      demoDailyActivities.find(
        (activity) =>
          activity.user_id === userId && activity.activity_date === date
      ) ?? null
    );
  }

  const { data, error } = await supabase
    .from("daily_activities")
    .select(ACTIVITY_SELECT)
    .eq("user_id", userId)
    .eq("activity_date", date)
    .maybeSingle();

  if (error) {
    if (error.code === "42P01") {
      throw new Error(
        "The activity table is missing. Run supabase/migrations/0004_activity_tracking.sql, then try again."
      );
    }
    throw new Error(error.message);
  }

  return data as DailyActivityRecord | null;
}

async function listRecords(
  userId: string,
  startDate: string,
  endDate: string
): Promise<DailyActivityRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return demoDailyActivities.filter(
      (activity) =>
        activity.user_id === userId &&
        activity.activity_date >= startDate &&
        activity.activity_date <= endDate
    );
  }

  const { data, error } = await supabase
    .from("daily_activities")
    .select(ACTIVITY_SELECT)
    .eq("user_id", userId)
    .gte("activity_date", startDate)
    .lte("activity_date", endDate)
    .order("activity_date", { ascending: true });

  if (error) {
    if (error.code === "42P01") {
      throw new Error(
        "The activity table is missing. Run supabase/migrations/0004_activity_tracking.sql, then try again."
      );
    }
    throw new Error(error.message);
  }

  return (data ?? []) as DailyActivityRecord[];
}

export async function getActivityOverview(
  userId: string
): Promise<ActivityOverview> {
  const preferences = await getUserPreferences(userId);
  const profile = activityProfile(preferences);
  const today = dateKeyFromInstant(new Date(), profile.timezone);
  const startDate = addDaysToDateKey(today, -6);

  const [record, records] = await Promise.all([
    getRecord(userId, today),
    listRecords(userId, startDate, today),
  ]);

  const now = new Date();
  const current = summarize(record ?? emptyRecord(userId, today), profile, now);
  const byDate = new Map(records.map((item) => [item.activity_date, item]));
  const history = Array.from({ length: 7 }, (_, index) => {
    const date = addDaysToDateKey(startDate, index);
    const dayRecord = byDate.get(date) ?? emptyRecord(userId, date);
    return toHistoryPoint(summarize(dayRecord, profile, now));
  });

  return { activity: current, profile, history };
}

export async function saveDailyActivity(
  userId: string,
  input: UpdateDailyActivityInput
): Promise<{ activity: DailyActivitySummary; profile: ActivityProfile }> {
  const preferences = await getUserPreferences(userId);
  const profile = activityProfile(preferences);
  const today = dateKeyFromInstant(new Date(), profile.timezone);
  const date = input.date ?? today;
  const existing = await getRecord(userId, date);

  const nextSteps =
    input.steps ?? (existing?.steps ?? 0) + (input.add_steps ?? 0);
  const requestedSource = input.source ?? existing?.source ?? "manual";
  const source =
    nextSteps > 0 &&
    existing &&
    existing.steps > 0 &&
    existing.source !== requestedSource
      ? "mixed"
      : requestedSource;

  const now = new Date();
  const totals = computeActivityTotals({
    steps: nextSteps,
    weightKg: profile.weight_kg ?? undefined,
    heightCm: profile.height_cm ?? undefined,
    goalSteps: profile.daily_step_goal,
    elapsedHours: elapsedHoursForDate(date, profile.timezone, now),
  });

  const record: DailyActivityRecord = {
    ...(existing ?? emptyRecord(userId, date)),
    ...totals,
    user_id: userId,
    activity_date: date,
    source,
    updated_at: now.toISOString(),
  };

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const index = demoDailyActivities.findIndex(
      (activity) =>
        activity.user_id === userId && activity.activity_date === date
    );
    if (index >= 0) {
      demoDailyActivities[index] = record;
    } else {
      demoDailyActivities.push(record);
    }
    return { activity: summarize(record, profile, now), profile };
  }

  const { data, error } = await supabase
    .from("daily_activities")
    .upsert(
      {
        user_id: userId,
        activity_date: date,
        steps: totals.steps,
        distance_meters: totals.distance_meters,
        active_energy_kcal: totals.active_energy_kcal,
        resting_energy_kcal: totals.resting_energy_kcal,
        calories_burned_kcal: totals.calories_burned_kcal,
        active_minutes: totals.active_minutes,
        goal_steps: totals.goal_steps,
        source,
      },
      { onConflict: "user_id,activity_date" }
    )
    .select(ACTIVITY_SELECT)
    .single();

  if (error) {
    if (error.code === "42P01") {
      throw new Error(
        "The activity table is missing. Run supabase/migrations/0004_activity_tracking.sql, then try again."
      );
    }
    throw new Error(error.message);
  }

  const saved = data as DailyActivityRecord;
  return { activity: summarize(saved, profile, now), profile };
}
