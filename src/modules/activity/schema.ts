import { z } from "zod";
import { dateKeyFromInstant, dayBoundsUtc } from "@/lib/date";

export const DEFAULT_WEIGHT_KG = 72;
export const DEFAULT_HEIGHT_CM = 175;
export const DEFAULT_STEP_GOAL = 8000;

export const ACTIVITY_LIMITS = {
  maxSteps: 200_000,
  minWeightKg: 25,
  maxWeightKg: 300,
  minHeightCm: 100,
  maxHeightCm: 250,
  minStepGoal: 1_000,
  maxStepGoal: 100_000,
} as const;

// Walking energy expenditure is roughly 0.00057 kcal per kg per step. This is
// deliberately conservative and is shown as an estimate in the UI.
const ACTIVE_KCAL_PER_KG_STEP = 0.00057;
// Resting burn is approximated at 1 kcal per kg per hour (a neutral BMR proxy
// without requiring age/sex data).
const RESTING_KCAL_PER_KG_HOUR = 1;
// Average walking stride is about 0.415% of standing height.
const STRIDE_HEIGHT_FACTOR = 0.00415;

export const activityDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date");

export const updateDailyActivitySchema = z
  .object({
    date: activityDateSchema.optional(),
    steps: z.number().int().min(0).max(ACTIVITY_LIMITS.maxSteps).optional(),
    add_steps: z.number().int().min(1).max(50_000).optional(),
    source: z.enum(["sensor", "manual", "mixed"]).optional(),
  })
  .refine((value) => value.steps !== undefined || value.add_steps !== undefined, {
    message: "Provide steps or add_steps",
  });

export type UpdateDailyActivityInput = z.infer<typeof updateDailyActivitySchema>;

export function clampSteps(steps: number): number {
  return Math.min(ACTIVITY_LIMITS.maxSteps, Math.max(0, Math.round(steps)));
}

export function estimateStrideMeters(heightCm = DEFAULT_HEIGHT_CM): number {
  const safeHeight = Math.min(
    ACTIVITY_LIMITS.maxHeightCm,
    Math.max(ACTIVITY_LIMITS.minHeightCm, heightCm)
  );
  return safeHeight * STRIDE_HEIGHT_FACTOR;
}

export function estimateDistanceMeters(
  steps: number,
  heightCm = DEFAULT_HEIGHT_CM
): number {
  return Math.max(0, Math.round(clampSteps(steps) * estimateStrideMeters(heightCm)));
}

export function estimateActiveEnergyKcal(
  steps: number,
  weightKg = DEFAULT_WEIGHT_KG
): number {
  const safeWeight = Math.min(
    ACTIVITY_LIMITS.maxWeightKg,
    Math.max(ACTIVITY_LIMITS.minWeightKg, weightKg)
  );
  return Math.max(0, Math.round(clampSteps(steps) * safeWeight * ACTIVE_KCAL_PER_KG_STEP));
}

export function estimateActiveMinutes(steps: number): number {
  return Math.min(1_440, Math.max(0, Math.round(clampSteps(steps) / 100)));
}

export function estimateRestingEnergyKcal(
  weightKg: number,
  elapsedHours: number
): number {
  const safeWeight = Math.min(
    ACTIVITY_LIMITS.maxWeightKg,
    Math.max(ACTIVITY_LIMITS.minWeightKg, weightKg)
  );
  const safeHours = Math.min(24, Math.max(0, elapsedHours));
  return Math.max(0, Math.round(safeWeight * RESTING_KCAL_PER_KG_HOUR * safeHours));
}

export interface ActivityTotals {
  steps: number;
  distance_meters: number;
  active_energy_kcal: number;
  resting_energy_kcal: number;
  calories_burned_kcal: number;
  active_minutes: number;
  goal_steps: number;
  goal_progress: number;
}

export function computeActivityTotals({
  steps,
  weightKg = DEFAULT_WEIGHT_KG,
  heightCm = DEFAULT_HEIGHT_CM,
  goalSteps = DEFAULT_STEP_GOAL,
  elapsedHours,
}: {
  steps: number;
  weightKg?: number;
  heightCm?: number;
  goalSteps?: number;
  elapsedHours: number;
}): ActivityTotals {
  const safeSteps = clampSteps(steps);
  const safeGoal = Math.min(
    ACTIVITY_LIMITS.maxStepGoal,
    Math.max(ACTIVITY_LIMITS.minStepGoal, Math.round(goalSteps))
  );
  const active = estimateActiveEnergyKcal(safeSteps, weightKg);
  const resting = estimateRestingEnergyKcal(weightKg, elapsedHours);

  return {
    steps: safeSteps,
    distance_meters: estimateDistanceMeters(safeSteps, heightCm),
    active_energy_kcal: active,
    resting_energy_kcal: resting,
    calories_burned_kcal: active + resting,
    active_minutes: estimateActiveMinutes(safeSteps),
    goal_steps: safeGoal,
    goal_progress: Math.min(100, Math.round((safeSteps / safeGoal) * 100)),
  };
}

/** Hours elapsed in a calendar date, capped to that date's full day. */
export function elapsedHoursForDate(
  dateKey: string,
  timeZone = "UTC",
  now: Date = new Date()
): number {
  const todayKey = dateKeyFromInstant(now, timeZone);
  if (dateKey < todayKey) return 24;
  if (dateKey > todayKey) return 0;

  const { start_at } = dayBoundsUtc(dateKey, timeZone);
  const elapsed = (now.getTime() - new Date(start_at).getTime()) / 3_600_000;
  return Math.min(24, Math.max(0, elapsed));
}
