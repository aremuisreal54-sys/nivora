export type ActivitySource = "sensor" | "manual" | "mixed";

/** Persisted movement summary for one calendar day in the user's timezone. */
export interface DailyActivityRecord {
  id: string;
  user_id: string;
  activity_date: string;
  steps: number;
  distance_meters: number;
  active_energy_kcal: number;
  resting_energy_kcal: number;
  calories_burned_kcal: number;
  active_minutes: number;
  goal_steps: number;
  source: ActivitySource;
  created_at: string;
  updated_at: string;
}

/** A computed day summary. Stored counters are enriched with live resting burn. */
export interface DailyActivitySummary extends DailyActivityRecord {
  goal_progress: number;
}

export interface ActivityProfile {
  weight_kg: number | null;
  height_cm: number | null;
  daily_step_goal: number;
  timezone: string;
}

export interface ActivityHistoryPoint {
  date: string;
  steps: number;
  active_energy_kcal: number;
  calories_burned_kcal: number;
  goal_steps: number;
}

export interface ActivityOverview {
  activity: DailyActivitySummary;
  profile: ActivityProfile;
  history: ActivityHistoryPoint[];
}
