"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Flame,
  Footprints,
  MapPin,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Square,
  Timer,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { dateKeyFromInstant } from "@/lib/date";
import { cn } from "@/lib/utils";
import {
  clampSteps,
  computeActivityTotals,
  DEFAULT_HEIGHT_CM,
  DEFAULT_WEIGHT_KG,
  elapsedHoursForDate,
} from "@/modules/activity/schema";
import { createStepDetector } from "@/modules/activity/step-detector";
import type {
  ActivityOverview,
  ActivityProfile,
  ActivitySource,
  DailyActivitySummary,
} from "@/modules/activity/types";

type SensorStatus =
  | "unsupported"
  | "idle"
  | "requesting"
  | "active"
  | "denied"
  | "error";

interface PendingSave {
  steps: number;
  source: ActivitySource;
}

const RING_RADIUS = 52;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const SAVE_DELAY_MS = 1200;

function defaultProfile(): ActivityProfile {
  return {
    weight_kg: DEFAULT_WEIGHT_KG,
    height_cm: DEFAULT_HEIGHT_CM,
    daily_step_goal: 8000,
    timezone: "UTC",
  };
}

function localSummary(
  current: DailyActivitySummary,
  steps: number,
  profile: ActivityProfile
): DailyActivitySummary {
  const totals = computeActivityTotals({
    steps,
    weightKg: profile.weight_kg ?? DEFAULT_WEIGHT_KG,
    heightCm: profile.height_cm ?? DEFAULT_HEIGHT_CM,
    goalSteps: profile.daily_step_goal,
    elapsedHours: elapsedHoursForDate(current.activity_date, profile.timezone),
  });
  return { ...current, ...totals };
}

function motionMagnitude(event: DeviceMotionEvent): number | null {
  const gravity = event.accelerationIncludingGravity;
  if (gravity) {
    const x = gravity.x ?? 0;
    const y = gravity.y ?? 0;
    const z = gravity.z ?? 0;
    if (x !== 0 || y !== 0 || z !== 0) return Math.hypot(x, y, z);
  }

  const free = event.acceleration;
  if (!free) return null;
  const x = free.x ?? 0;
  const y = free.y ?? 0;
  const z = free.z ?? 0;
  return Math.hypot(x, y, z);
}

const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"] as const;

function weekdayLabel(dateKey: string): string {
  return WEEKDAY_LABELS[new Date(`${dateKey}T12:00:00.000Z`).getUTCDay()];
}

function Metric({
  icon: Icon,
  label,
  value,
  unit,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  unit: string;
  tone: string;
}) {
  return (
    <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3 transition-all duration-200 hover:-translate-y-px hover:border-indigo-500/30">
      <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
        <Icon className={cn("h-3.5 w-3.5", tone)} />
        {label}
      </div>
      <div className="mt-1.5 flex items-baseline gap-1">
        <span key={value} className="nv-pop text-xl font-semibold text-zinc-100">
          {value}
        </span>
        <span className="text-[10px] text-zinc-500">{unit}</span>
      </div>
    </div>
  );
}

export function DailyActivityTracker() {
  const [activity, setActivity] = useState<DailyActivitySummary | null>(null);
  const [profile, setProfile] = useState<ActivityProfile>(defaultProfile);
  const [history, setHistory] = useState<ActivityOverview["history"]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [manualSteps, setManualSteps] = useState("250");
  const [sensorStatus, setSensorStatus] = useState<SensorStatus>("idle");
  const [motionSeen, setMotionSeen] = useState(false);

  const activityRef = useRef<DailyActivitySummary | null>(null);
  const profileRef = useRef<ActivityProfile>(defaultProfile());
  const stepsRef = useRef(0);
  const pendingRef = useRef<PendingSave | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushingRef = useRef(false);
  const motionHandlerRef = useRef<((event: DeviceMotionEvent) => void) | null>(null);
  const motionSeenRef = useRef(false);
  const detectorRef = useRef(createStepDetector());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/v1/activity/today", {
        cache: "no-store",
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error?.message ?? "Could not load activity.");
      }
      const overview = payload.data as ActivityOverview;
      activityRef.current = overview.activity;
      profileRef.current = overview.profile;
      stepsRef.current = overview.activity.steps;
      setActivity(overview.activity);
      setProfile(overview.profile);
      setHistory(overview.history);
      setError("");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not load activity."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const flush = useCallback(async (keepalive = false) => {
    if (flushingRef.current) return;
    const pending = pendingRef.current;
    if (!pending) return;

    flushingRef.current = true;
    pendingRef.current = null;
    setSaving(true);
    try {
      const response = await fetch("/api/v1/activity/today", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ steps: pending.steps, source: pending.source }),
        keepalive,
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error?.message ?? "Could not save activity.");
      }
      setSavedAt(new Date());
      setError("");
      if (!pendingRef.current && stepsRef.current === pending.steps) {
        const next = payload.data.activity as DailyActivitySummary;
        const nextProfile = payload.data.profile as ActivityProfile;
        activityRef.current = next;
        profileRef.current = nextProfile;
        setActivity(next);
        setProfile(nextProfile);
      }
    } catch (caught) {
      if (!pendingRef.current) pendingRef.current = pending;
      setError(
        caught instanceof Error ? caught.message : "Could not save activity."
      );
      if (!keepalive) {
        timerRef.current = setTimeout(() => void flush(), 5_000);
      }
    } finally {
      flushingRef.current = false;
      setSaving(false);
    }
  }, []);

  const applySteps = useCallback(
    (nextSteps: number, source: ActivitySource) => {
      const current = activityRef.current;
      if (!current) return;

      const safeSteps = clampSteps(nextSteps);
      const nextActivity = localSummary(current, safeSteps, profileRef.current);
      stepsRef.current = safeSteps;
      activityRef.current = nextActivity;
      setActivity(nextActivity);
      setHistory((items) =>
        items.map((item) =>
          item.date === nextActivity.activity_date
            ? {
                ...item,
                steps: safeSteps,
                active_energy_kcal: nextActivity.active_energy_kcal,
                calories_burned_kcal: nextActivity.calories_burned_kcal,
              }
            : item
        )
      );

      pendingRef.current = { steps: safeSteps, source };
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush]
  );

  const stopSensor = useCallback(() => {
    const handler = motionHandlerRef.current;
    if (handler) {
      window.removeEventListener("devicemotion", handler);
      motionHandlerRef.current = null;
    }
    motionSeenRef.current = false;
    setMotionSeen(false);
    setSensorStatus((current) =>
      current === "active" || current === "requesting" ? "idle" : current
    );
    void flush(true);
  }, [flush]);

  const startSensor = useCallback(async () => {
    if (sensorStatus === "active") {
      stopSensor();
      return;
    }
    if (typeof window === "undefined" || !("DeviceMotionEvent" in window)) {
      setSensorStatus("unsupported");
      return;
    }

    setSensorStatus("requesting");
    setError("");
    try {
      const ctor = window.DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<"granted" | "denied">;
      };
      if (typeof ctor.requestPermission === "function") {
        const permission = await ctor.requestPermission();
        if (permission !== "granted") {
          setSensorStatus("denied");
          return;
        }
      }

      detectorRef.current.reset();
      motionSeenRef.current = false;
      setMotionSeen(false);

      const handler = (event: DeviceMotionEvent) => {
        const magnitude = motionMagnitude(event);
        if (magnitude === null) return;

        if (!motionSeenRef.current) {
          motionSeenRef.current = true;
          setMotionSeen(true);
        }

        if (detectorRef.current.process(magnitude, performance.now())) {
          applySteps(stepsRef.current + 1, "sensor");
        }
      };

      motionHandlerRef.current = handler;
      window.addEventListener("devicemotion", handler);
      setSensorStatus("active");
    } catch {
      setSensorStatus("error");
      setError(
        "Motion access could not start. Check browser permissions or add steps manually."
      );
    }
  }, [applySteps, sensorStatus, stopSensor]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (typeof window !== "undefined" && !("DeviceMotionEvent" in window)) {
      setSensorStatus("unsupported");
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      const current = activityRef.current;
      if (!current) return;

      const today = dateKeyFromInstant(new Date(), profileRef.current.timezone);
      if (current.activity_date !== today) {
        void load();
        return;
      }

      const refreshed = localSummary(current, stepsRef.current, profileRef.current);
      activityRef.current = refreshed;
      setActivity(refreshed);
      setHistory((items) =>
        items.map((item) =>
          item.date === refreshed.activity_date
            ? {
                ...item,
                active_energy_kcal: refreshed.active_energy_kcal,
                calories_burned_kcal: refreshed.calories_burned_kcal,
              }
            : item
        )
      );
    }, 15_000);

    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => {
    return () => {
      const handler = motionHandlerRef.current;
      if (handler) window.removeEventListener("devicemotion", handler);
      if (timerRef.current) clearTimeout(timerRef.current);
      void flush(true);
    };
  }, [flush]);

  function addManualSteps(amount?: number) {
    const parsed =
      typeof amount === "number" ? amount : Number.parseInt(manualSteps, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    applySteps(stepsRef.current + Math.round(parsed), "manual");
  }

  function resetDay() {
    if (!window.confirm("Reset today's steps and activity totals to zero?")) return;
    applySteps(0, "manual");
  }

  if (loading || !activity) {
    return (
      <Card className="border-rose-500/20 bg-gradient-to-br from-rose-500/10 to-indigo-500/5">
        <div className="flex items-center gap-3 text-sm text-zinc-400">
          <Activity className="nv-float h-5 w-5 text-rose-300" />
          Loading today&apos;s movement…
        </div>
      </Card>
    );
  }

  const sensorActive = sensorStatus === "active";
  const sensorLabel: Record<SensorStatus, string> = {
    unsupported: "Motion sensor unavailable on this device",
    idle: "Live step counting is off",
    requesting: "Waiting for motion permission…",
    active: motionSeen ? "Counting steps live" : "Listening for movement…",
    denied: "Motion permission denied",
    error: "Motion sensor could not start",
  };
  const sensorHint: Record<SensorStatus, string> = {
    unsupported:
      "Open NIVORA on a phone with a motion sensor, or add steps manually.",
    idle: "Start tracking to count steps as you move. Keep this tab open.",
    requesting: "Approve Motion & Orientation access when your browser asks.",
    active: motionSeen
      ? "Real-time pulses are being detected. Steps save automatically."
      : "No motion events yet. Try walking, or use manual entry.",
    denied:
      "Enable Motion & Orientation Access in browser settings, or add steps manually if this device has no sensor.",
    error: "You can still log steps manually below.",
  };

  const chart = history.map((item) =>
    item.date === activity.activity_date
      ? {
          ...item,
          steps: activity.steps,
          active_energy_kcal: activity.active_energy_kcal,
          calories_burned_kcal: activity.calories_burned_kcal,
        }
      : item
  );
  const chartMax = Math.max(
    profile.daily_step_goal,
    ...chart.map((item) => item.steps),
    1
  );
  const weeklySteps = chart.reduce((sum, item) => sum + item.steps, 0);

  return (
    <Card className="relative overflow-hidden border-rose-500/20 bg-gradient-to-br from-rose-500/10 via-white/60 to-indigo-500/10 p-5 dark:via-zinc-950/80">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-fuchsia-500/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-32 -left-20 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl"
      />

      <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-rose-500/30 bg-rose-500/10 text-rose-200">
              <Activity className="mr-1 h-3 w-3" /> Health space
            </Badge>
            <h2 className="text-lg font-semibold text-zinc-100">Daily Movement</h2>
            {saving && (
              <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                <Save className="h-3 w-3 animate-pulse" /> Saving…
              </span>
            )}
            {!saving && savedAt && (
              <span className="text-[11px] text-zinc-500">
                Saved {savedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
          </div>

          <div className="flex items-center gap-5">
            <div className="relative h-32 w-32 shrink-0">
              <svg viewBox="0 0 120 120" className="h-32 w-32 -rotate-90">
                <defs>
                  <linearGradient id="nvActivityRing" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#ea7052" />
                    <stop offset="55%" stopColor="#988aa3" />
                    <stop offset="100%" stopColor="#7b7fda" />
                  </linearGradient>
                </defs>
                <circle
                  cx="60"
                  cy="60"
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth="10"
                  className="stroke-zinc-200 dark:stroke-zinc-800/80"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="url(#nvActivityRing)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={
                    RING_CIRCUMFERENCE * (1 - activity.goal_progress / 100)
                  }
                  className="drop-shadow-[0_0_8px_rgba(236,72,153,0.45)] transition-[stroke-dashoffset] duration-500 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <Footprints className="mb-0.5 h-4 w-4 text-rose-300" />
                <span
                  key={activity.steps}
                  className="nv-pop text-2xl font-semibold tracking-tight text-zinc-100"
                >
                  {activity.steps.toLocaleString()}
                </span>
                <span className="text-[10px] text-zinc-500">steps today</span>
              </div>
            </div>

            <div className="space-y-2 text-xs text-zinc-400">
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-24 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-400 to-fuchsia-500 transition-all duration-500"
                    style={{ width: `${activity.goal_progress}%` }}
                  />
                </div>
                <span className="font-medium text-zinc-200">
                  {activity.goal_progress}%
                </span>
              </div>
              <p>
                Goal{" "}
                <span className="text-zinc-200">
                  {profile.daily_step_goal.toLocaleString()}
                </span>
              </p>
              <p className="text-[11px] leading-relaxed text-zinc-500">
                Estimates use {profile.weight_kg ?? DEFAULT_WEIGHT_KG} kg ·{" "}
                {profile.height_cm ?? DEFAULT_HEIGHT_CM} cm.{" "}
                <Link href="/settings" className="text-indigo-300 hover:underline">
                  Adjust
                </Link>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Metric
              icon={Zap}
              label="Energy spent"
              value={activity.active_energy_kcal.toLocaleString()}
              unit="active kcal"
              tone="text-amber-300"
            />
            <Metric
              icon={Flame}
              label="Calories burned"
              value={activity.calories_burned_kcal.toLocaleString()}
              unit="active + resting"
              tone="text-rose-300"
            />
            <Metric
              icon={MapPin}
              label="Distance"
              value={(activity.distance_meters / 1000).toFixed(2)}
              unit="km"
              tone="text-emerald-300"
            />
            <Metric
              icon={Timer}
              label="Active time"
              value={String(activity.active_minutes)}
              unit="min"
              tone="text-indigo-300"
            />
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    "h-2.5 w-2.5 rounded-full",
                    sensorActive ? "nv-live-dot bg-emerald-400" : "bg-zinc-600"
                  )}
                />
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                    <Radio className="h-3.5 w-3.5 text-emerald-300" />
                    {sensorLabel[sensorStatus]}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {sensorHint[sensorStatus]}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant={sensorActive ? "secondary" : "primary"}
                disabled={sensorStatus === "unsupported" || sensorStatus === "requesting"}
                onClick={() => void startSensor()}
              >
                {sensorActive ? (
                  <>
                    <Square className="h-3.5 w-3.5" /> Stop
                  </>
                ) : (
                  <>
                    <Radio className="h-3.5 w-3.5" /> Start live tracking
                  </>
                )}
              </Button>
            </div>

            <div className="mt-3 grid gap-2 border-t border-zinc-800/80 pt-3 sm:grid-cols-[1fr_auto_auto_auto]">
              <input
                type="number"
                min={1}
                max={50_000}
                value={manualSteps}
                onChange={(event) => setManualSteps(event.target.value)}
                aria-label="Steps to add manually"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => addManualSteps()}
                disabled={!Number.parseInt(manualSteps, 10)}
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => addManualSteps(500)}
              >
                +500
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={resetDay}
                aria-label="Reset today's activity"
                title="Reset today's activity"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {error && (
            <p className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 p-2.5 text-[11px] text-rose-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          )}

          {chart.length > 0 && (
            <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-200">Last 7 days</span>
                <span className="text-zinc-500">
                  {weeklySteps.toLocaleString()} steps
                </span>
              </div>
              <div className="mt-3 flex h-14 items-end gap-2">
                {chart.map((day) => {
                  const isToday = day.date === activity.activity_date;
                  const height = Math.max(
                    4,
                    Math.round((day.steps / chartMax) * 100)
                  );
                  return (
                    <div
                      key={day.date}
                      className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                      title={`${day.date}: ${day.steps.toLocaleString()} steps`}
                    >
                      <div className="flex h-10 w-full items-end">
                        <div
                          className={cn(
                            "w-full rounded-t-md transition-all duration-500 group-hover:opacity-100",
                            isToday
                              ? "bg-gradient-to-t from-indigo-500 via-violet-500 to-fuchsia-500 shadow-lg shadow-fuchsia-950/40"
                              : "bg-zinc-300 group-hover:bg-indigo-500/60 dark:bg-zinc-700/70"
                          )}
                          style={{ height: `${height}%` }}
                        />
                      </div>
                      <span
                        className={cn(
                          "text-[10px]",
                          isToday ? "text-zinc-200" : "text-zinc-600"
                        )}
                      >
                        {weekdayLabel(day.date)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
