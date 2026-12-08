"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Moon, Sparkles, Sun } from "lucide-react";
import { Card, Badge } from "@/components/ui/card";
import { Button, buttonClasses } from "@/components/ui/button";
import { useProfile } from "@/components/profile-provider";
import { useTheme } from "@/components/theme-provider";
import { useUIStore } from "@/lib/store/ui-store";
import { profileInitials } from "@/lib/user-display";
import { cn } from "@/lib/utils";
import { PushToggle } from "@/components/notifications/push-toggle";
import { GCalSettingsCard } from "@/components/settings/gcal-settings-card";

interface Preferences {
  theme: "dark" | "light";
  week_starts_on: number;
  work_day_start: string;
  work_day_end: string;
  default_reminder_minutes: number;
  nova_mode: "assistant" | "manual";
  nova_auto_create_simple_tasks: boolean;
  nova_auto_reschedule: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  timezone: string;
  height_cm: number | null;
  weight_kg: number | null;
  daily_step_goal: number;
}

const emptyPreferences: Preferences = {
  theme: "dark",
  week_starts_on: 1,
  work_day_start: "08:00",
  work_day_end: "21:00",
  default_reminder_minutes: 15,
  nova_mode: "assistant",
  nova_auto_create_simple_tasks: true,
  nova_auto_reschedule: false,
  quiet_hours_start: null,
  quiet_hours_end: null,
  timezone: "UTC",
  height_cm: 175,
  weight_kg: 72,
  daily_step_goal: 8000,
};

function shortTime(value: string | null): string {
  return value ? value.slice(0, 5) : "";
}

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { profile, refresh: refreshProfile } = useProfile();
  const setOnboardingOpen = useUIStore((state) => state.setOnboardingOpen);
  const [preferences, setPreferences] = useState<Preferences>(emptyPreferences);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"student" | "teacher">("student");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState(false);
  const [health, setHealth] = useState<{
    mode: string;
    database?: string;
    aiProvider: string;
    aiModel: string;
    novaAiLive: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      fetch("/api/v1/settings/preferences", { cache: "no-store" }).then(
        (response) => response.json()
      ),
      fetch("/api/v1/health", { cache: "no-store" }).then((response) =>
        response.json()
      ),
    ])
      .then(([prefResult, healthResult]) => {
        if (!active) return;
        if (prefResult.status === "fulfilled" && prefResult.value.ok) {
          setPreferences(prefResult.value.data.preferences);
        } else {
          setMessage("Could not load preferences.");
        }
        if (healthResult.status === "fulfilled" && healthResult.value.ok) {
          setHealth(healthResult.value.data);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setPreferences((current) => ({ ...current, [key]: value }));
    setMessage("");
  }

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/settings/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error?.message ?? "Save failed");
      }
      setPreferences(payload.data.preferences);
      setMessage("Preferences saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? "");
      setRole(profile.role ?? "student");
    }
  }, [profile]);

  async function saveProfile() {
    if (!fullName.trim()) {
      setProfileError(true);
      setProfileMessage("Enter your display name.");
      return;
    }

    setProfileSaving(true);
    setProfileMessage("");
    try {
      const response = await fetch("/api/v1/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: fullName.trim(), role }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error?.message ?? "Could not save profile");
      }
      const next = await refreshProfile();
      setFullName(next?.full_name ?? fullName.trim());
      setProfileError(false);
      setProfileMessage("Profile saved.");
    } catch (error) {
      setProfileError(true);
      setProfileMessage(
        error instanceof Error ? error.message : "Could not save profile."
      );
    } finally {
      setProfileSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Settings &amp; Preferences
        </h1>
        <p className="text-sm text-zinc-400">
          Configure NOVA autonomy, working hours, reminders, and external calendars.
        </p>
      </div>

      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Your Profile</h2>
            <p className="text-xs text-zinc-400">
              Your name appears in greetings and the workspace header.
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-600/20 text-sm font-semibold text-indigo-300">
            {profileInitials(profile?.full_name, profile?.email)}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-zinc-400">
            Display name
            <input
              value={fullName}
              onChange={(event) => {
                setFullName(event.target.value);
                setProfileMessage("");
              }}
              placeholder="How should NOVA address you?"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs text-zinc-400">
            Email
            <input
              value={profile?.email ?? ""}
              readOnly
              disabled
              placeholder="Not available in demo mode"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-400 opacity-70"
            />
          </label>
          <label className="space-y-1 text-xs text-zinc-400 sm:col-span-2">
            Community role
            <select
              value={role}
              onChange={(event) => {
                setRole(event.target.value as "student" | "teacher");
                setProfileMessage("");
              }}
              aria-label="Community role"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="student">
                Student — join groups, add coursemates, attend class rooms
              </option>
              <option value="teacher">
                Teacher — create live class rooms and share materials
              </option>
            </select>
          </label>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-800 pt-4">
          <Button size="sm" onClick={saveProfile} disabled={profileSaving}>
            {profileSaving ? "Saving…" : "Save Profile"}
          </Button>
          {profileMessage && (
            <span
              className={cn(
                "text-xs",
                profileError ? "text-rose-400" : "text-emerald-400"
              )}
            >
              {profileMessage}
            </span>
          )}
        </div>
      </Card>

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">Life Spaces</h2>
          <p className="text-xs text-zinc-400">
            Create, rename, and colour the spaces that group your tasks and projects.
          </p>
        </div>
        <Link
          href="/spaces"
          className={buttonClasses({ variant: "secondary", size: "sm" })}
        >
          Manage spaces
        </Link>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">Appearance</h2>
          <p className="text-xs text-zinc-400">
            Choose a theme. Your choice syncs across devices when signed in.
          </p>
        </div>
        <div className="flex gap-2">
          {(
            [
              { value: "light" as const, label: "Light", icon: Sun },
              { value: "dark" as const, label: "Dark", icon: Moon },
            ]
          ).map((option) => {
            const Icon = option.icon;
            const selected = theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  update("theme", option.value);
                  setTheme(option.value);
                }}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
                  selected
                    ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-200"
                    : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                )}
                aria-pressed={selected}
              >
                <Icon className="h-4 w-4" />
                {option.label}
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">Welcome &amp; help</h2>
          <p className="text-xs text-zinc-400">
            Revisit the guided tour of the Command Centre, NOVA, Academics and
            Community whenever you need a refresher.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setOnboardingOpen(true)}
        >
          <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
          Replay welcome tour
        </Button>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Movement Profile
          </h2>
          <p className="text-xs text-zinc-400">
            Used for the Health space&apos;s step, distance, energy, and calorie
            estimates. Nothing is shared.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="space-y-1 text-xs text-zinc-400">
            Height (cm)
            <input
              type="number"
              min={100}
              max={250}
              value={preferences.height_cm ?? ""}
              onChange={(event) =>
                update(
                  "height_cm",
                  event.target.value === "" ? null : Number(event.target.value)
                )
              }
              placeholder="175"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs text-zinc-400">
            Weight (kg)
            <input
              type="number"
              min={25}
              max={300}
              value={preferences.weight_kg ?? ""}
              onChange={(event) =>
                update(
                  "weight_kg",
                  event.target.value === "" ? null : Number(event.target.value)
                )
              }
              placeholder="72"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs text-zinc-400">
            Daily step goal
            <input
              type="number"
              min={1000}
              max={100000}
              step={500}
              value={preferences.daily_step_goal}
              onChange={(event) =>
                update("daily_step_goal", Number(event.target.value))
              }
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>
        </div>
        <p className="text-[11px] text-zinc-500">
          Calorie burn is an estimate: active movement plus a resting-burn proxy
          based on the current time of day.
        </p>
      </Card>

      <Card className="space-y-3">
        <PushToggle />
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">NOVA Operating Mode</h2>
            <p className="text-xs text-zinc-400">
              Assistant mode lets NOVA execute approved actions and stage plans.
            </p>
          </div>
          <select
            value={preferences.nova_mode}
            onChange={(event) =>
              update("nova_mode", event.target.value as Preferences["nova_mode"])
            }
            aria-label="NOVA mode"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200"
          >
            <option value="assistant">Assistant Mode</option>
            <option value="manual">Recommend Only</option>
          </select>
        </div>

        <label className="flex items-center justify-between border-t border-zinc-800 pt-4 text-sm">
          <div>
            <div className="font-medium text-zinc-200">
              Auto-create simple tasks via natural language
            </div>
            <div className="text-xs text-zinc-400">
              Destructive deletions and multi-event reschedules still require approval.
            </div>
          </div>
          <input
            type="checkbox"
            checked={preferences.nova_auto_create_simple_tasks}
            onChange={(event) => update("nova_auto_create_simple_tasks", event.target.checked)}
            className="h-4 w-4 accent-indigo-600"
          />
        </label>

        <label className="flex items-center justify-between border-t border-zinc-800 pt-4 text-sm">
          <div>
            <div className="font-medium text-zinc-200">Automatic rescheduling</div>
            <div className="text-xs text-zinc-400">
              Allow NOVA to stage reschedule proposals without being asked.
            </div>
          </div>
          <input
            type="checkbox"
            checked={preferences.nova_auto_reschedule}
            onChange={(event) => update("nova_auto_reschedule", event.target.checked)}
            className="h-4 w-4 accent-indigo-600"
          />
        </label>

        <div className="grid gap-4 border-t border-zinc-800 pt-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-zinc-400">
            Work day start
            <input
              type="time"
              value={shortTime(preferences.work_day_start)}
              onChange={(event) => update("work_day_start", event.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200"
            />
          </label>
          <label className="space-y-1 text-xs text-zinc-400">
            Work day end
            <input
              type="time"
              value={shortTime(preferences.work_day_end)}
              onChange={(event) => update("work_day_end", event.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200"
            />
          </label>
          <label className="space-y-1 text-xs text-zinc-400">
            Timezone (IANA)
            <input
              value={preferences.timezone}
              onChange={(event) => update("timezone", event.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200"
            />
          </label>
          <label className="space-y-1 text-xs text-zinc-400">
            Default reminder (minutes before)
            <input
              type="number"
              min={0}
              max={1440}
              value={preferences.default_reminder_minutes}
              onChange={(event) =>
                update("default_reminder_minutes", Number(event.target.value))
              }
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200"
            />
          </label>
          <label className="space-y-1 text-xs text-zinc-400">
            Quiet hours start
            <input
              type="time"
              value={shortTime(preferences.quiet_hours_start)}
              onChange={(event) => update("quiet_hours_start", event.target.value || null)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200"
            />
          </label>
          <label className="space-y-1 text-xs text-zinc-400">
            Quiet hours end
            <input
              type="time"
              value={shortTime(preferences.quiet_hours_end)}
              onChange={(event) => update("quiet_hours_end", event.target.value || null)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200"
            />
          </label>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-800 pt-4">
          <Button size="sm" onClick={save} disabled={saving || loading}>
            {saving ? "Saving…" : "Save Preferences"}
          </Button>
          {message && (
            <span className="text-xs text-emerald-400">{message}</span>
          )}
        </div>
      </Card>

      <Card className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Workspace Database
          </h2>
          <p className="text-xs text-zinc-400">
            {health?.database === "not_ready"
              ? "Run supabase/setup.sql in the Supabase SQL editor, then reload to enable data storage."
              : health?.database === "demo"
                ? "Demo data is stored in memory. Add Supabase keys to persist your work."
                : "Profiles, tasks, notes, and calendar tables live in Supabase."}
          </p>
        </div>
        <Badge
          className={
            health?.database === "ready"
              ? "border-emerald-500/30 text-emerald-300"
              : health?.database === "not_ready"
                ? "border-amber-500/30 text-amber-300"
                : "border-indigo-500/30 text-indigo-300"
          }
        >
          {health?.database === "ready"
            ? "Connected"
            : health?.database === "not_ready"
              ? "Setup required"
              : health?.database === "demo"
                ? "Demo data"
                : "Not checked"}
        </Badge>
      </Card>

      <Card className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            NOVA AI Engine ({health?.aiModel ?? "gemini-2.5-flash"})
          </h2>
          <p className="text-xs text-zinc-400">
            Configure <code className="text-zinc-200">GEMINI_API_KEY</code> in{" "}
            <code className="text-zinc-200">.env.local</code> for live Gemini tool calling.
          </p>
        </div>
        <Badge
          className={
            health?.novaAiLive
              ? "border-emerald-500/30 text-emerald-300"
              : "border-amber-500/30 text-amber-300"
          }
        >
          {health?.novaAiLive ? "Gemini Live" : "Local Fallback"}
        </Badge>
      </Card>

      <GCalSettingsCard />
    </div>
  );
}
