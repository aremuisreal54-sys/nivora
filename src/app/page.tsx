"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { Card, Badge } from "@/components/ui/card";
import { Button, buttonClasses } from "@/components/ui/button";
import { useProfile } from "@/components/profile-provider";
import { useUIStore } from "@/lib/store/ui-store";
import { isSupabaseConfigured } from "@/lib/env";
import { getClientDatabaseStatus } from "@/lib/client-database-status";
import { displayName, timeOfDayGreeting } from "@/lib/user-display";
import { formatTimeRange } from "@/lib/utils";
import type { EventRecord, TaskRecord } from "@/lib/demo-data";

const ACCOUNT_BANNER_KEY = "nivora:account-banner-dismissed";

interface DashboardDeadline {
  id?: string;
  title?: string;
  start_at?: string;
  end_at?: string;
  type?: string;
  source_type?: string;
  location?: string | null;
  priority?: string | null;
}

interface DashboardPayload {
  date: string;
  todayTasks: TaskRecord[];
  overdueTasks: TaskRecord[];
  upcomingEvents: EventRecord[];
  deadlines: DashboardDeadline[];
  completionRate: number;
  totalTasks: number;
  completedTasks: number;
  openTasks: number;
  pendingProposals: { id: string; summary: string }[];
}

type DeadlineKind = "Task" | "Assignment" | "Exam" | "Class" | "Responsibility";

interface DeadlineView {
  key: string;
  title: string;
  timeLabel: string;
  kind: DeadlineKind;
  location: string | null;
  priority: string | null;
  href: string;
  moduleLabel: string;
}

const DEADLINE_DESTINATIONS: Record<
  DeadlineKind,
  { href: string; moduleLabel: string }
> = {
  Task: { href: "/tasks", moduleLabel: "Tasks" },
  Assignment: { href: "/academics", moduleLabel: "Academics" },
  Exam: { href: "/academics", moduleLabel: "Academics" },
  Class: { href: "/calendar", moduleLabel: "Calendar" },
  Responsibility: { href: "/calendar", moduleLabel: "Calendar" },
};

function readTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function deadlineKind(deadline: DashboardDeadline): DeadlineKind {
  const type = (deadline.type ?? "").toLowerCase();
  const sourceType = (deadline.source_type ?? "").toLowerCase();

  if (type === "exam" || sourceType === "exam") return "Exam";
  if (type === "class_session" || sourceType === "class_session") return "Class";
  if (type === "assignment" || sourceType === "assignment") return "Assignment";
  if (
    type === "deadline" ||
    sourceType === "deadline" ||
    type === "task" ||
    sourceType === "task"
  ) {
    return "Task";
  }
  return "Responsibility";
}

function formatDeadlineWindow(start: string | null, end: string | null): string {
  if (!start) return "Date TBA";
  const startDate = new Date(start);
  if (Number.isNaN(startDate.getTime())) return "Date TBA";

  const formatter = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const startLabel = formatter.format(startDate);
  if (!end) return startLabel;

  const endDate = new Date(end);
  if (
    Number.isNaN(endDate.getTime()) ||
    endDate.getTime() <= startDate.getTime()
  ) {
    return startLabel;
  }
  return `${startLabel} – ${formatter.format(endDate)}`;
}

function normalizeDeadline(
  deadline: DashboardDeadline,
  index: number
): DeadlineView | null {
  if (!deadline || typeof deadline !== "object") return null;

  const title = readTrimmedString(deadline.title);
  const start = readTrimmedString(deadline.start_at);
  if (!title && !start) return null;

  const kind = deadlineKind(deadline);
  return {
    key: readTrimmedString(deadline.id) ?? `deadline-${index}-${start ?? title}`,
    title: title ?? "Untitled responsibility",
    timeLabel: formatDeadlineWindow(start, readTrimmedString(deadline.end_at)),
    kind,
    location: readTrimmedString(deadline.location),
    priority: readTrimmedString(deadline.priority),
    ...DEADLINE_DESTINATIONS[kind],
  };
}

export default function DashboardPage() {
  const { setNovaDrawerOpen } = useUIStore();
  const { profile, loading: profileLoading } = useProfile();
  const authAvailable = isSupabaseConfigured();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loadState, setLoadState] = useState<
    "loading" | "ready" | "setup" | "error"
  >("loading");
  const [quickTitle, setQuickTitle] = useState("");
  const [quickError, setQuickError] = useState("");
  const [showAccountBanner, setShowAccountBanner] = useState(true);

  const greeting = timeOfDayGreeting(new Date(), profile?.timezone);
  const name = displayName(profile?.full_name, profile?.email);

  useEffect(() => {
    if (authAvailable) {
      setShowAccountBanner(false);
      return;
    }
    try {
      if (window.localStorage.getItem(ACCOUNT_BANNER_KEY) === "1") {
        setShowAccountBanner(false);
      }
    } catch {
      // Storage can be unavailable in private modes; keep the banner visible.
    }
  }, [authAvailable]);

  function dismissAccountBanner() {
    setShowAccountBanner(false);
    try {
      window.localStorage.setItem(ACCOUNT_BANNER_KEY, "1");
    } catch {
      // Ignore storage failures.
    }
  }

  async function loadDashboard() {
    try {
      const database = await getClientDatabaseStatus();
      if (database === "not_ready") {
        setData(null);
        setLoadState("setup");
        return;
      }
      const res = await fetch("/api/v1/dashboard/today", { cache: "no-store" });
      const json: {
        ok?: boolean;
        data?: DashboardPayload;
        error?: { code?: string };
      } = await res.json();
      if (json.ok && json.data) {
        setData(json.data);
        setLoadState("ready");
      } else if (json.error?.code === "SETUP_REQUIRED") {
        setLoadState("setup");
      } else {
        setLoadState("error");
      }
    } catch {
      setLoadState("error");
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setQuickError("");
    const res = await fetch("/api/v1/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: quickTitle.trim(),
        status: "upcoming",
        priority: "medium",
      }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setQuickError(json?.error?.message ?? "Could not add that task.");
      return;
    }
    setQuickTitle("");
    await loadDashboard();
  }

  async function toggleComplete(task: TaskRecord) {
    const res =
      task.status === "completed"
        ? await fetch(`/api/v1/tasks/${task.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "upcoming" }),
          })
        : await fetch(`/api/v1/tasks/${task.id}/complete`, {
            method: "POST",
          });
    if (res.ok) {
      await loadDashboard();
    }
  }

  const todayLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  const deadlineViews = (data?.deadlines ?? [])
    .map((deadline, index) => normalizeDeadline(deadline, index))
    .filter((deadline): deadline is DeadlineView => deadline !== null);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col gap-3 sm:gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-widest text-indigo-400">
            {todayLabel}
          </p>
          <h1 className="mt-0.5 truncate text-xl font-semibold tracking-tight text-zinc-100 sm:mt-1 sm:text-2xl">
            {greeting}
            {profileLoading || !profile ? "" : `, ${name}`}
          </h1>
          <p className="hidden text-sm text-zinc-400 sm:block">
            Here&apos;s your unified view of today&apos;s schedule, priorities, and
            NOVA insights.
          </p>
        </div>

        <form onSubmit={handleQuickAdd} className="flex w-full max-w-sm gap-2">
          <input
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Quick add a task for today..."
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
          />
          <Button type="submit">
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </form>
      </div>

      {quickError && (
        <p className="text-xs text-rose-400" role="status">
          {quickError}
        </p>
      )}

      {showAccountBanner && !authAvailable && (
        <div className="flex flex-col gap-3 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-medium text-zinc-100">
                Keep your progress — create your account
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                You&apos;re exploring NIVORA in demo mode. Sign up to save your
                tasks, notes, calendar, and NOVA history to your own workspace.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 pl-11 sm:pl-0">
            <Link
              href="/login?mode=signup&next=%2F"
              className={buttonClasses({ size: "sm" })}
            >
              Create account
            </Link>
            <Link
              href="/login?next=%2F"
              className={buttonClasses({ variant: "secondary", size: "sm" })}
            >
              Sign in
            </Link>
            <button
              type="button"
              onClick={dismissAccountBanner}
              aria-label="Dismiss account banner"
              title="Dismiss"
              className="ml-1 rounded p-1 text-zinc-500 hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* KPI Summary Row */}
      <div className="nv-stagger-children grid grid-cols-4 gap-1.5 sm:gap-3">
        <Card className="p-2.5 sm:p-3">
          <div className="truncate text-xs text-zinc-400">Today</div>
          <div className="mt-0.5 text-base font-semibold text-zinc-100 sm:mt-1 sm:text-lg">
            {data?.todayTasks.length ?? "—"}
          </div>
          <div className="hidden text-xs text-zinc-500 sm:block">Active queue</div>
        </Card>
        <Card className="p-2.5 sm:p-3">
          <div className="truncate text-xs text-zinc-400">Overdue</div>
          <div className="mt-0.5 text-base font-semibold text-amber-400 sm:mt-1 sm:text-lg">
            {data?.overdueTasks.length ?? "—"}
          </div>
          <div className="hidden text-xs text-zinc-500 sm:block">Reschedule</div>
        </Card>
        <Card className="p-2.5 sm:p-3">
          <div className="truncate text-xs text-zinc-400">Scheduled</div>
          <div className="mt-0.5 text-base font-semibold text-indigo-400 sm:mt-1 sm:text-lg">
            {data?.upcomingEvents.length ?? "—"}
          </div>
          <div className="hidden text-xs text-zinc-500 sm:block">Blocks</div>
        </Card>
        <Card className="p-2.5 sm:p-3">
          <div className="truncate text-xs text-zinc-400">Done</div>
          <div className="mt-0.5 text-base font-semibold text-emerald-400 sm:mt-1 sm:text-lg">
            {data ? `${data.completionRate}%` : "—"}
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${data?.completionRate ?? 0}%` }}
            />
          </div>
        </Card>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        {/* Today's Tasks + Overdue */}
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">
                Today&apos;s Priority Tasks
              </h2>
              <span className="text-xs text-zinc-500">Click circle to complete</span>
            </div>
            <div className="mt-3 space-y-2">
              {data && data.todayTasks.length === 0 && (
                <p className="rounded-lg border border-dashed border-zinc-800 bg-zinc-900/40 p-3 text-xs text-zinc-500">
                  Nothing scheduled for today. Add a task above or ask NOVA to plan
                  your day.
                </p>
              )}
              {data?.todayTasks.map((t) => (
                <div
                  key={t.id}
                  className="nv-hover-lift flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-900/50 px-3 py-2.5 hover:border-indigo-500/30"
                >
                  <button
                    onClick={() => toggleComplete(t)}
                    className="flex items-center gap-3 text-left"
                  >
                    <CheckCircle2
                      className={
                        t.status === "completed"
                          ? "h-4 w-4 text-emerald-400"
                          : "h-4 w-4 text-zinc-500 hover:text-indigo-400"
                      }
                    />
                    <div>
                      <div
                        className={
                          t.status === "completed"
                            ? "text-sm text-zinc-500 line-through"
                            : "text-sm text-zinc-100"
                        }
                      >
                        {t.title}
                      </div>
                      {t.estimated_minutes && (
                        <div className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500">
                          <Clock className="h-3 w-3" /> {t.estimated_minutes}m est.
                        </div>
                      )}
                    </div>
                  </button>
                  <Badge>{t.priority}</Badge>
                </div>
              ))}
            </div>
          </Card>

          {data && data.overdueTasks.length > 0 && (
            <Card className="border-amber-500/30 bg-amber-950/10">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium text-amber-300">
                  <AlertTriangle className="h-4 w-4" />
                  Overdue Tasks ({data.overdueTasks.length})
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setNovaDrawerOpen(true)}
                >
                  <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                  Reschedule with NOVA
                </Button>
              </div>
              <ul className="mt-3 space-y-2">
                {data.overdueTasks.map((t) => (
                  <li
                    key={t.id}
                    className="nv-hover-lift flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-3 py-2 text-sm hover:border-amber-500/30"
                  >
                    <button
                      onClick={() => toggleComplete(t)}
                      className="flex items-center gap-2.5 text-left"
                    >
                      <CheckCircle2 className="h-4 w-4 text-zinc-500 hover:text-emerald-400" />
                      <span>{t.title}</span>
                    </button>
                    <Badge className="border-amber-500/30 text-amber-300">
                      {t.priority}
                    </Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                <CalendarClock className="h-4 w-4 text-indigo-400" />
                Upcoming Responsibilities
                {deadlineViews.length > 0 && (
                  <Badge className="border-indigo-500/30 text-indigo-300">
                    {deadlineViews.length}
                  </Badge>
                )}
              </div>
              <Link
                href="/calendar"
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                Open calendar
              </Link>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              Upcoming tasks, assignments, and exams projected from your calendar.
            </p>
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
              {loadState === "loading" ? (
                <p className="rounded-lg border border-dashed border-zinc-800 bg-zinc-900/40 p-3 text-xs text-zinc-500">
                  Loading responsibilities...
                </p>
              ) : loadState === "setup" ? (
                <p className="rounded-lg border border-dashed border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-200">
                  Run <code className="text-amber-100">supabase/setup.sql</code>{" "}
                  in the Supabase SQL editor, then reload to populate your
                  responsibilities.
                </p>
              ) : loadState === "error" ? (
                <p className="rounded-lg border border-dashed border-zinc-800 bg-zinc-900/40 p-3 text-xs text-zinc-500">
                  Could not load your calendar. Check your connection and try
                  again.
                </p>
              ) : deadlineViews.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-800 bg-zinc-900/40 p-3 text-xs text-zinc-500">
                  No upcoming responsibilities in the current calendar window.
                </p>
              ) : (
                deadlineViews.map((deadline) => (
                  <div
                    key={deadline.key}
                    className="nv-hover-lift flex flex-col gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-3 hover:border-indigo-500/30 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className="border-indigo-500/30 text-indigo-300">
                          {deadline.kind}
                        </Badge>
                        {deadline.priority && (
                          <span className="text-xs capitalize text-amber-300">
                            {deadline.priority}
                          </span>
                        )}
                      </div>
                      <div
                        className="mt-1 truncate text-sm font-medium text-zinc-100"
                        title={deadline.title}
                      >
                        {deadline.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500">
                        <Clock className="h-3 w-3" />
                        {deadline.timeLabel}
                      </div>
                      {deadline.location && (
                        <div className="mt-0.5 truncate text-xs text-zinc-500">
                          {deadline.location}
                        </div>
                      )}
                    </div>
                    <Link
                      href={deadline.href}
                      aria-label={`Open ${deadline.moduleLabel} for ${deadline.title}`}
                      className={buttonClasses({ variant: "ghost", size: "sm" })}
                    >
                      Open {deadline.moduleLabel}
                    </Link>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* Right Column: Today's Timeline & NOVA Brief */}
        <div className="space-y-4">
          <Card className="border-indigo-500/30 bg-indigo-950/10">
            <div className="flex items-center gap-2 text-sm font-semibold text-indigo-300">
              <Sparkles className="h-4 w-4" />
              NOVA Daily Recommendations
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-300">
              {data?.pendingProposals[0]?.summary ??
                "Your calendar has open afternoon focus windows. Ask NOVA to time-block your high-priority tasks."}
            </p>
            <Button
              size="sm"
              className="mt-3 w-full"
              onClick={() => setNovaDrawerOpen(true)}
            >
              Open NOVA Assistant
            </Button>
          </Card>

          <Card className="border-emerald-500/20 bg-emerald-950/10">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Productivity Review
              </div>
              <Badge className="border-emerald-500/30 text-emerald-300">
                {data ? `${data.completionRate}%` : "—"}
              </Badge>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${data?.completionRate ?? 0}%` }}
              />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-zinc-900/60 p-2">
                <dt className="text-zinc-500">Completed</dt>
                <dd className="mt-0.5 font-medium text-emerald-300">
                  {data ? `${data.completedTasks}/${data.totalTasks}` : "—"}
                </dd>
              </div>
              <div className="rounded-lg bg-zinc-900/60 p-2">
                <dt className="text-zinc-500">Open</dt>
                <dd className="mt-0.5 font-medium text-zinc-100">
                  {data?.openTasks ?? "—"}
                </dd>
              </div>
              <div className="rounded-lg bg-zinc-900/60 p-2">
                <dt className="text-zinc-500">Today&apos;s plan</dt>
                <dd className="mt-0.5 font-medium text-indigo-300">
                  {data?.todayTasks.length ?? "—"}
                </dd>
              </div>
              <div className="rounded-lg bg-zinc-900/60 p-2">
                <dt className="text-zinc-500">Overdue</dt>
                <dd className="mt-0.5 font-medium text-amber-300">
                  {data?.overdueTasks.length ?? "—"}
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-zinc-500">
              Derived from recorded tasks; open excludes completed and cancelled.
            </p>
          </Card>

          <Card>
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <CalendarClock className="h-4 w-4 text-indigo-400" />
              Upcoming Schedule
            </div>
            <div className="mt-3 space-y-2.5">
              {data && data.upcomingEvents.length === 0 && (
                <p className="rounded-lg border border-dashed border-zinc-800 bg-zinc-900/40 p-3 text-xs text-zinc-500">
                  No scheduled blocks yet. Add one from the calendar.
                </p>
              )}
              {data?.upcomingEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg border border-zinc-800/80 bg-zinc-900/60 p-2.5"
                >
                  <div className="text-xs font-medium text-indigo-300">
                    {formatTimeRange(ev.start_at, ev.end_at)}
                  </div>
                  <div className="mt-0.5 text-sm font-medium text-zinc-100">
                    {ev.title}
                  </div>
                  {ev.location && (
                    <div className="mt-0.5 text-xs text-zinc-500">{ev.location}</div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
