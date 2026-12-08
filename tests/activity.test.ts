import { describe, expect, it } from "vitest";
import {
  clampSteps,
  computeActivityTotals,
  elapsedHoursForDate,
  estimateActiveEnergyKcal,
  estimateDistanceMeters,
  updateDailyActivitySchema,
} from "@/modules/activity/schema";
import { createStepDetector } from "@/modules/activity/step-detector";

describe("activity estimates", () => {
  it("derives steps, distance, energy, calories, and goal progress", () => {
    const totals = computeActivityTotals({
      steps: 8_000,
      weightKg: 72,
      heightCm: 175,
      goalSteps: 8_000,
      elapsedHours: 12,
    });

    expect(totals.steps).toBe(8_000);
    expect(totals.distance_meters).toBe(5_810);
    expect(totals.active_energy_kcal).toBe(328);
    expect(totals.resting_energy_kcal).toBe(864);
    expect(totals.calories_burned_kcal).toBe(1_192);
    expect(totals.active_minutes).toBe(80);
    expect(totals.goal_progress).toBe(100);
  });

  it("scales active energy with body weight and handles zero", () => {
    expect(estimateActiveEnergyKcal(10_000, 60)).toBe(342);
    expect(estimateActiveEnergyKcal(10_000, 90)).toBe(513);
    expect(estimateActiveEnergyKcal(0, 72)).toBe(0);
    expect(estimateDistanceMeters(0, 175)).toBe(0);
  });

  it("clamps inputs into supported ranges", () => {
    expect(clampSteps(-20)).toBe(0);
    expect(clampSteps(999_999)).toBe(200_000);
    expect(
      computeActivityTotals({ steps: 500, goalSteps: 1, elapsedHours: 0 }).goal_steps
    ).toBe(1_000);
    expect(
      computeActivityTotals({ steps: 500, goalSteps: 0, elapsedHours: 0 })
        .goal_progress
    ).toBe(50);
  });
});

describe("activity elapsed time", () => {
  it("uses the user's timezone and clamps past/future days", () => {
    const now = new Date("2026-12-03T12:00:00.000Z");
    expect(elapsedHoursForDate("2026-12-03", "UTC", now)).toBe(12);
    expect(elapsedHoursForDate("2026-12-02", "UTC", now)).toBe(24);
    expect(elapsedHoursForDate("2026-12-04", "UTC", now)).toBe(0);
    expect(elapsedHoursForDate("2026-12-03", "America/New_York", now)).toBe(7);
  });
});

describe("activity updates", () => {
  it("accepts absolute steps or an increment", () => {
    expect(updateDailyActivitySchema.parse({ steps: 1200 }).steps).toBe(1200);
    expect(updateDailyActivitySchema.parse({ add_steps: 400 }).add_steps).toBe(400);
    expect(
      updateDailyActivitySchema.parse({ add_steps: 10, source: "sensor" }).source
    ).toBe("sensor");
  });

  it("rejects invalid counts, dates, and empty updates", () => {
    expect(updateDailyActivitySchema.safeParse({}).success).toBe(false);
    expect(updateDailyActivitySchema.safeParse({ steps: -1 }).success).toBe(false);
    expect(
      updateDailyActivitySchema.safeParse({ add_steps: 1, date: "03-12-2026" })
        .success
    ).toBe(false);
  });
});

describe("live step detector", () => {
  it("counts a spike above the movement baseline", () => {
    const detector = createStepDetector();

    expect(detector.process(9.81, 0)).toBe(false);
    expect(detector.process(12, 100)).toBe(true);
  });

  it("ignores sensor noise that stays near the baseline", () => {
    const detector = createStepDetector();
    const noisy = [9.81, 10.1, 9.7, 10.3, 9.6, 10.2, 9.8, 10.05];

    const steps = noisy.map((magnitude, index) =>
      detector.process(magnitude, index * 100)
    );

    expect(steps.some(Boolean)).toBe(false);
  });

  it("requires a quiet sample and the cooldown before another step", () => {
    const detector = createStepDetector();

    expect(detector.process(12, 100)).toBe(true);
    // Still elevated, so the detector is not re-armed.
    expect(detector.process(12, 150)).toBe(false);
    // Settled, re-armed, but the cooldown has not elapsed.
    expect(detector.process(9.81, 200)).toBe(false);
    expect(detector.process(12, 300)).toBe(false);
    // Cooldown complete.
    expect(detector.process(12, 400)).toBe(true);
  });

  it("resets its baseline and cooldown state", () => {
    const detector = createStepDetector();

    expect(detector.process(12, 100)).toBe(true);
    detector.reset();
    expect(detector.process(12, 200)).toBe(true);
  });

  it("rejects non-finite samples", () => {
    const detector = createStepDetector();

    expect(detector.process(Number.NaN, 100)).toBe(false);
    expect(detector.process(12, Number.POSITIVE_INFINITY)).toBe(false);
  });
});
