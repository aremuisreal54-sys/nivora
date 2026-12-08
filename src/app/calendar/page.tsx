"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import type {
  DatesSetArg,
  EventContentArg,
  EventDropArg,
} from "@fullcalendar/core";
import type { EventResizeDoneArg } from "@fullcalendar/interaction";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  Menu,
  Plus,
  RefreshCw,
  Save,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TaskRecord } from "@/lib/demo-data";

interface CalendarItem {
  id: string;
  source_id: string;
  title: string;
  description?: string | null;
  category: string;
  start_at: string;
  end_at: string;
  location: string | null;
  source_type: string;
}

interface GCalStatus {
  oauthConfigured: boolean;
  connected: boolean;
  accountEmail: string | null;
  targetCalendarId: string;
  syncEnabled: boolean;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  syncedItemsCount: number;
}

const CATEGORIES = [
  "academic",
  "personal",
  "professional",
  "meetings",
  "projects",
  "health_fitness",
  "spiritual",
] as const;

type EventCategory = (typeof CATEGORIES)[number];
type FilterCategory = EventCategory | "deadline";
type CalendarView = "timeGridDay" | "timeGridWeek" | "dayGridMonth" | "schedule";

const CATEGORY_META: Record<
  FilterCategory,
  { label: string; color: string; bg: string }
> = {
  academic: { label: "Academics", color: "#10b981", bg: "rgba(16, 185, 129, 0.18)" },
  personal: { label: "Personal", color: "#6366f1", bg: "rgba(99, 102, 241, 0.2)" },
  professional: { label: "Work", color: "#0ea5e9", bg: "rgba(14, 165, 233, 0.18)" },
  meetings: { label: "Meetings", color: "#a855f7", bg: "rgba(168, 85, 247, 0.2)" },
  projects: { label: "Projects", color: "#8b5cf6", bg: "rgba(139, 92, 246, 0.2)" },
  health_fitness: { label: "Health & Fitness", color: "#ec4899", bg: "rgba(236, 72, 153, 0.18)" },
  spiritual: { label: "Spiritual", color: "#14b8a6", bg: "rgba(20, 184, 166, 0.18)" },
  deadline: { label: "Task Deadlines", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.2)" },
};

const FILTERS: FilterCategory[] = [...CATEGORIES, "deadline"];

const VIEW_OPTIONS: Array<{ value: CalendarView; label: string }> = [
  { value: "timeGridDay", label: "Day" },
  { value: "timeGridWeek", label: "Week" },
  { value: "dayGridMonth", label: "Month" },
  { value: "schedule", label: "Schedule" },
];

interface EventForm {
  title: string;
  category: EventCategory;
  start: string;
  end: string;
  location: string;
  description: string;
}

function toLocalInput(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function nextHour(): Date {
  const date = new Date();
  date.setMinutes(0, 0, 0);
  date.setHours(date.getHours() + 1);
  return date;
}

function emptyForm(start?: Date, end?: Date): EventForm {
  const from = start ?? nextHour();
  const to = end ?? new Date(from.getTime() + 3600000);
  return {
    title: "",
    category: "personal",
    start: toLocalInput(from),
    end: toLocalInput(to),
    location: "",
    description: "",
  };
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function normalizeCategory(value: string | null | undefined): EventCategory {
  return (CATEGORIES as readonly string[]).includes(value ?? "")
    ? (value as EventCategory)
    : "personal";
}

function buildMiniMonthCells(monthDate: Date): Date[] {
  const first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay());
  return Array.from({ length: 42 }, (_, idx) => {
    const d = new Date(start);
    d.setDate(start.getDate() + idx);
    return d;
  });
}

function renderGoogleEventContent(arg: EventContentArg) {
  const category = String(arg.event.extendedProps.category ?? "personal") as FilterCategory;
  const meta = CATEGORY_META[category] ?? CATEGORY_META.personal;
  const location = arg.event.extendedProps.location as string | null;

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden rounded-[5px] px-1.5 py-0.5 text-[11px] leading-tight"
      style={{
        borderLeft: `3px solid ${meta.color}`,
        backgroundColor: meta.bg,
      }}
    >
      <div className="flex items-center gap-1 truncate font-medium text-zinc-100">
        {arg.timeText ? (
          <span className="shrink-0 text-[10px] font-normal text-zinc-300">
            {arg.timeText}
          </span>
        ) : null}
        <span className="truncate">{arg.event.title}</span>
      </div>
      {location ? (
        <div className="truncate text-[10px] text-zinc-400">{location}</div>
      ) : null}
    </div>
  );
}

export default function CalendarPage() {
  const [events, setEvents] = useState<CalendarItem[]>([]);
  const [deadlines, setDeadlines] = useState<CalendarItem[]>([]);
  const [openTasks, setOpenTasks] = useState<TaskRecord[]>([]);
  const [gcal, setGcal] = useState<GCalStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [view, setView] = useState<CalendarView>("timeGridWeek");
  const [rangeTitle, setRangeTitle] = useState("Calendar");
  const [focusDate, setFocusDate] = useState<Date>(() => new Date());
  const [miniMonth, setMiniMonth] = useState<Date>(() => new Date());
  const [hiddenCategories, setHiddenCategories] = useState<Set<FilterCategory>>(
    () => new Set()
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarItem | null>(null);
  const [inspecting, setInspecting] = useState<CalendarItem | null>(null);
  const [form, setForm] = useState<EventForm>(() => emptyForm());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const calendarRef = useRef<FullCalendar | null>(null);

  const loadAll = useCallback(async () => {
    const [calRes, taskRes, gcalRes] = await Promise.all([
      fetch("/api/v1/calendar/unified").then((r) => r.json()),
      fetch("/api/v1/tasks").then((r) => r.json()),
      fetch("/api/v1/integrations/gcal/status").then((r) => r.json()),
    ]);
    if (calRes.ok) {
      setEvents(calRes.data.events);
      setDeadlines(calRes.data.deadlines);
    } else {
      setBanner(calRes.error?.message ?? "Could not load your calendar.");
    }
    if (taskRes.ok) {
      setOpenTasks(
        (taskRes.data.tasks as TaskRecord[]).filter(
          (t) => t.status !== "completed" && t.status !== "cancelled"
        )
      );
    }
    if (gcalRes.ok) {
      setGcal(gcalRes.data);
    }
  }, []);

  useEffect(() => {
    loadAll();
    const params = new URLSearchParams(window.location.search);
    if (params.get("gcal") === "connected") {
      setBanner("Google Calendar connected! Your events and tasks are synced to your phone.");
    } else if (params.get("gcal_error")) {
      setBanner(`Google Calendar error: ${params.get("gcal_error")}`);
    }
  }, [loadAll]);

  async function handleSyncNow() {
    setSyncing(true);
    setBanner(null);
    try {
      const res = await fetch("/api/v1/integrations/gcal/sync", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? "Sync failed");
      }
      setBanner(
        `Synced with Google Calendar (${json.data.pushed} pushed, ${json.data.pulled} pulled).`
      );
      await loadAll();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not sync.");
    } finally {
      setSyncing(false);
    }
  }

  function openCreate(start?: Date, end?: Date) {
    setEditing(null);
    setForm(emptyForm(start, end));
    setError("");
    setModalOpen(true);
  }

  function openEdit(item: CalendarItem) {
    setEditing(item);
    setForm({
      title: item.title,
      category: normalizeCategory(item.category),
      start: toLocalInput(item.start_at),
      end: toLocalInput(item.end_at),
      location: item.location ?? "",
      description: item.description ?? "",
    });
    setError("");
    setModalOpen(true);
  }

  async function saveEvent(allowOverlap = false) {
    if (!form.title.trim()) {
      setError("Event title is required.");
      return;
    }
    const startAt = new Date(form.start);
    const endAt = new Date(form.end);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      setError("Choose a valid start and end time.");
      return;
    }
    if (endAt.getTime() <= startAt.getTime()) {
      setError("End time must be after start time.");
      return;
    }

    setSaving(true);
    setError("");
    const payload = {
      title: form.title.trim(),
      category: form.category,
      start_at: startAt.toISOString(),
      end_at: endAt.toISOString(),
      location: form.location.trim() || null,
      description: form.description.trim() || null,
      allow_overlap: allowOverlap,
    };

    try {
      const response = await fetch(
        editing ? "/api/v1/events" : "/api/v1/calendar/unified",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            editing ? { id: editing.source_id, ...payload } : payload
          ),
        }
      );
      const json = await response.json();
      if (!response.ok || !json.ok) {
        if (json.error?.code === "CONFLICT_DETECTED" && !allowOverlap) {
          const proceed = window.confirm(
            `${json.error.message} Schedule it anyway?`
          );
          if (proceed) {
            await saveEvent(true);
            return;
          }
        }
        throw new Error(json.error?.message ?? "Could not save event.");
      }

      setModalOpen(false);
      setEditing(null);
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save event.");
    } finally {
      setSaving(false);
    }
  }

  async function removeEvent() {
    if (!editing) return;
    if (!window.confirm(`Delete "${editing.title}"?`)) return;
    setSaving(true);
    try {
      const response = await fetch(
        `/api/v1/events?id=${encodeURIComponent(editing.source_id)}`,
        { method: "DELETE" }
      );
      const json = await response.json();
      if (!response.ok || !json.ok) {
        throw new Error(json.error?.message ?? "Could not delete event.");
      }
      setModalOpen(false);
      setEditing(null);
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete event.");
    } finally {
      setSaving(false);
    }
  }

  async function handleEventMoveOrResize(info: EventDropArg | EventResizeDoneArg) {
    const item = allItems.find((entry) => entry.id === info.event.id);
    if (!item || (item.source_type !== "manual" && item.source_type !== "time_block")) {
      info.revert();
      return;
    }
    const start = info.event.start;
    const end = info.event.end ?? new Date(start!.getTime() + 3600000);
    const res = await fetch("/api/v1/events", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: item.source_id,
        start_at: start!.toISOString(),
        end_at: end.toISOString(),
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      info.revert();
      setBanner(json.error?.message ?? "Could not move event due to conflict.");
      return;
    }
    await loadAll();
  }

  async function quickTimeBlockTask(task: TaskRecord) {
    const start = nextHour();
    const durationMin = Math.min(180, Math.max(30, task.estimated_minutes ?? 60));
    const end = new Date(start.getTime() + durationMin * 60000);
    const res = await fetch(`/api/v1/tasks/${task.id}/time-block`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        start_at: start.toISOString(),
        end_at: end.toISOString(),
        allow_overlap: true,
      }),
    });
    if (res.ok) {
      setBanner(`Time-blocked "${task.title}" on your calendar.`);
      await loadAll();
    }
  }

  function shiftRange(direction: -1 | 1) {
    if (view === "schedule") {
      const next = new Date(focusDate);
      next.setDate(next.getDate() + direction * 7);
      setFocusDate(next);
      return;
    }
    const api = calendarRef.current?.getApi();
    if (!api) return;
    if (direction < 0) api.prev();
    else api.next();
  }

  function goToday() {
    const now = new Date();
    setFocusDate(now);
    setMiniMonth(now);
    calendarRef.current?.getApi().today();
  }

  function changeView(nextView: CalendarView) {
    setView(nextView);
    if (nextView !== "schedule") {
      setTimeout(() => {
        calendarRef.current?.getApi().changeView(nextView);
      }, 0);
    }
  }

  function jumpToDate(date: Date) {
    setFocusDate(date);
    setMiniMonth(date);
    if (view !== "schedule") {
      calendarRef.current?.getApi().gotoDate(date);
    }
  }

  function toggleCategory(category: FilterCategory) {
    setHiddenCategories((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }

  const allItems = useMemo(() => [...events, ...deadlines], [events, deadlines]);

  const visibleItems = useMemo(
    () =>
      allItems.filter((item) => {
        const cat =
          item.source_type === "deadline"
            ? "deadline"
            : normalizeCategory(item.category);
        return !hiddenCategories.has(cat);
      }),
    [allItems, hiddenCategories]
  );

  const eventDayKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const item of visibleItems) {
      const d = new Date(item.start_at);
      if (!Number.isNaN(d.getTime())) keys.add(localDateKey(d));
    }
    return keys;
  }, [visibleItems]);

  const fcEvents = useMemo(
    () =>
      visibleItems.map((item) => {
        const isDeadline = item.source_type === "deadline";
        const category = isDeadline ? "deadline" : normalizeCategory(item.category);
        const editable = item.source_type === "manual" || item.source_type === "time_block";
        return {
          id: item.id,
          title: item.title,
          start: item.start_at,
          end: isDeadline ? undefined : item.end_at,
          allDay: false,
          editable,
          backgroundColor: "transparent",
          borderColor: "transparent",
          extendedProps: {
            category,
            location: item.location,
            description: item.description,
          },
        };
      }),
    [visibleItems]
  );

  const scheduleGroups = useMemo(() => {
    const start = new Date(focusDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 14);

    const groups = new Map<string, CalendarItem[]>();
    for (const item of visibleItems) {
      const d = new Date(item.start_at);
      if (Number.isNaN(d.getTime()) || d < start || d > end) continue;
      const key = localDateKey(d);
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [visibleItems, focusDate]);

  const miniCells = useMemo(() => buildMiniMonthCells(miniMonth), [miniMonth]);
  const todayKey = localDateKey(new Date());
  const focusKey = localDateKey(focusDate);

  return (
    <div className="-m-4 flex min-h-[calc(100vh-3.5rem)] flex-col md:-m-6">
      {/* Google Calendar Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-950/90 px-4 py-2.5">
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="rounded-full p-2 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
            aria-label="Toggle calendar sidebar"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5 text-indigo-400" />
            <span className="hidden text-base font-semibold tracking-tight text-zinc-100 sm:inline">
              Calendar
            </span>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={goToday}
            className="ml-1 rounded-md px-3"
          >
            Today
          </Button>

          <div className="flex items-center">
            <button
              type="button"
              onClick={() => shiftRange(-1)}
              className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
              aria-label="Previous"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => shiftRange(1)}
              className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
              aria-label="Next"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <h1 className="text-base font-medium tracking-tight text-zinc-100 sm:text-lg">
            {view === "schedule"
              ? `Schedule · ${focusDate.toLocaleDateString(undefined, {
                  month: "long",
                  year: "numeric",
                })}`
              : rangeTitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Google Calendar Phone Sync Control */}
          {gcal?.connected ? (
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-300">
              <Smartphone className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {gcal.accountEmail} ({gcal.targetCalendarId === "primary" ? "Phone" : "NIVORA"})
              </span>
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={syncing}
                className="ml-1 inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 font-medium hover:bg-emerald-500/30"
              >
                <RefreshCw className={cn("h-3 w-3", syncing && "animate-spin")} />
                {syncing ? "Syncing" : "Sync"}
              </button>
            </div>
          ) : (
            <a
              href={
                gcal?.oauthConfigured
                  ? "/api/v1/integrations/gcal/connect"
                  : "/settings#google-calendar"
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Smartphone className="h-3.5 w-3.5 text-indigo-400" />
              Connect Google Calendar
            </a>
          )}

          {/* View Switcher */}
          <div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-900 p-0.5">
            {VIEW_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => changeView(opt.value)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  view === opt.value
                    ? "bg-indigo-600 text-white"
                    : "text-zinc-400 hover:text-zinc-100"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {banner ? (
        <div className="flex items-center justify-between border-b border-indigo-500/30 bg-indigo-500/10 px-4 py-2 text-xs text-indigo-200">
          <span>{banner}</span>
          <button onClick={() => setBanner(null)} className="text-indigo-300 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        {/* Left Google-Calendar-Style Sidebar */}
        {sidebarOpen && (
          <aside className="hidden w-64 shrink-0 flex-col gap-5 border-r border-zinc-800 bg-zinc-950/70 p-4 lg:flex">
            <button
              type="button"
              onClick={() => openCreate()}
              className="inline-flex w-fit items-center gap-2.5 rounded-2xl border border-zinc-700/80 bg-zinc-900 px-5 py-3 text-sm font-medium text-zinc-100 shadow-md transition hover:bg-zinc-800"
            >
              <Plus className="h-5 w-5 text-indigo-400" />
              Create
            </button>

            {/* Mini Month Picker */}
            <div>
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-zinc-200">
                  {miniMonth.toLocaleDateString(undefined, {
                    month: "long",
                    year: "numeric",
                  })}
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setMiniMonth(
                        (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1)
                      )
                    }
                    className="rounded p-1 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMiniMonth(
                        (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1)
                      )
                    }
                    className="rounded p-1 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                    aria-label="Next month"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-y-1 text-center text-[10px] text-zinc-500">
                {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                  <div key={i}>{d}</div>
                ))}
                {miniCells.map((cell) => {
                  const key = localDateKey(cell);
                  const inMonth = cell.getMonth() === miniMonth.getMonth();
                  const isToday = key === todayKey;
                  const isFocused = key === focusKey;
                  const hasItems = eventDayKeys.has(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => jumpToDate(cell)}
                      className={cn(
                        "relative mx-auto flex h-7 w-7 items-center justify-center rounded-full text-[11px] transition",
                        !inMonth && "text-zinc-600",
                        inMonth && "text-zinc-200 hover:bg-zinc-800",
                        isFocused && !isToday && "bg-indigo-500/25 text-indigo-200",
                        isToday && "bg-indigo-600 font-semibold text-white"
                      )}
                    >
                      {cell.getDate()}
                      {hasItems && !isToday && (
                        <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-indigo-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* My Calendars (Layers) */}
            <div>
              <div className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                My Calendars
              </div>
              <div className="space-y-1">
                {FILTERS.map((cat) => {
                  const meta = CATEGORY_META[cat];
                  const visible = !hiddenCategories.has(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className="flex w-full items-center gap-2.5 rounded-md px-1.5 py-1 text-xs text-zinc-200 hover:bg-zinc-900"
                    >
                      <span
                        className="flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border"
                        style={{
                          borderColor: meta.color,
                          backgroundColor: visible ? meta.color : "transparent",
                        }}
                      >
                        {visible && <Check className="h-2.5 w-2.5 text-zinc-950 stroke-[3]" />}
                      </span>
                      <span className="truncate">{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Time-Block Tasks */}
            <div className="min-h-0 flex-1 overflow-y-auto border-t border-zinc-800 pt-3">
              <div className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Tasks to Schedule ({openTasks.length})
              </div>
              <div className="space-y-1.5">
                {openTasks.slice(0, 6).map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/50 px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate text-zinc-200">{task.title}</span>
                    <button
                      type="button"
                      onClick={() => quickTimeBlockTask(task)}
                      className="shrink-0 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300 hover:bg-indigo-500/30"
                      title="Schedule on calendar & sync to phone"
                    >
                      + Block
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        )}

        {/* Main Google Calendar Grid / Schedule */}
        <div className="min-w-0 flex-1 bg-zinc-950/30 p-2 sm:p-4">
          {view === "schedule" ? (
            <div className="mx-auto max-w-4xl space-y-4">
              {scheduleGroups.length === 0 ? (
                <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-10 text-center text-sm text-zinc-400">
                  No events or deadlines in the next 14 days. Click{" "}
                  <button
                    onClick={() => openCreate()}
                    className="text-indigo-400 underline"
                  >
                    Create
                  </button>{" "}
                  to add one.
                </div>
              ) : (
                scheduleGroups.map(([key, items]) => {
                  const dateObj = new Date(`${key}T12:00:00`);
                  return (
                    <div
                      key={key}
                      className="flex flex-col gap-2 border-b border-zinc-800/70 pb-4 sm:flex-row sm:gap-6"
                    >
                      <div className="w-32 shrink-0">
                        <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                          {dateObj.toLocaleDateString(undefined, { weekday: "short" })}
                        </div>
                        <div className="text-lg font-semibold text-zinc-100">
                          {dateObj.toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </div>
                      </div>
                      <div className="flex-1 space-y-2">
                        {items.map((item) => {
                          const cat =
                            item.source_type === "deadline"
                              ? "deadline"
                              : normalizeCategory(item.category);
                          const meta = CATEGORY_META[cat];
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                if (
                                  item.source_type === "manual" ||
                                  item.source_type === "time_block"
                                ) {
                                  openEdit(item);
                                } else {
                                  setInspecting(item);
                                }
                              }}
                              className="flex w-full items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-left hover:bg-zinc-900"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: meta.color }}
                                />
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-medium text-zinc-100">
                                    {item.title}
                                  </div>
                                  <div className="flex items-center gap-3 text-xs text-zinc-400">
                                    <span className="inline-flex items-center gap-1">
                                      <Clock className="h-3 w-3" />
                                      {new Date(item.start_at).toLocaleTimeString([], {
                                        hour: "numeric",
                                        minute: "2-digit",
                                      })}
                                    </span>
                                    {item.location && (
                                      <span className="inline-flex items-center gap-1 truncate">
                                        <MapPin className="h-3 w-3" />
                                        {item.location}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="nv-gcal-grid h-full rounded-xl border border-zinc-800 bg-zinc-950/90 p-2">
              <FullCalendar
                ref={calendarRef}
                plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
                initialView={view}
                headerToolbar={false}
                events={fcEvents}
                eventContent={renderGoogleEventContent}
                height="calc(100vh - 10.5rem)"
                nowIndicator
                selectable
                editable
                eventDrop={handleEventMoveOrResize}
                eventResize={handleEventMoveOrResize}
                select={(info) => openCreate(info.start, info.end)}
                datesSet={(arg: DatesSetArg) => {
                  setRangeTitle(arg.view.title);
                  setFocusDate(arg.view.calendar.getDate());
                }}
                eventClick={(info) => {
                  const item = allItems.find((entry) => entry.id === info.event.id);
                  if (!item) return;
                  if (
                    item.source_type === "manual" ||
                    item.source_type === "time_block"
                  ) {
                    openEdit(item);
                  } else {
                    setInspecting(item);
                  }
                }}
                dayMaxEvents={3}
                slotMinTime="00:00:00"
                slotMaxTime="24:00:00"
                scrollTime="08:00:00"
              />
            </div>
          )}
        </div>
      </div>

      {/* Mobile Floating Create Button */}
      <button
        type="button"
        onClick={() => openCreate()}
        className="fixed bottom-20 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-xl lg:hidden"
        aria-label="Create event"
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Event Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-16 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h2 className="text-base font-semibold text-zinc-100">
                {editing ? "Edit Event" : "New Calendar Event"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1 text-zinc-400 hover:text-zinc-100"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <input
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Add title..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs text-zinc-400">
                  Starts
                  <input
                    type="datetime-local"
                    value={form.start}
                    onChange={(e) => setForm((f) => ({ ...f, start: e.target.value }))}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                  />
                </label>
                <label className="space-y-1 text-xs text-zinc-400">
                  Ends
                  <input
                    type="datetime-local"
                    value={form.end}
                    onChange={(e) => setForm((f) => ({ ...f, end: e.target.value }))}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((category) => {
                  const meta = CATEGORY_META[category];
                  const selected = form.category === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, category }))}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition",
                        selected
                          ? "border-indigo-500 bg-indigo-500/20 text-zinc-100"
                          : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                      )}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: meta.color }}
                      />
                      {meta.label}
                    </button>
                  );
                })}
              </div>

              <input
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                placeholder="Add location (optional)"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-500"
              />

              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Add description (optional)"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-500"
              />

              {error && <p className="text-xs text-rose-400">{error}</p>}

              <div className="flex items-center justify-between border-t border-zinc-800 pt-3">
                {editing ? (
                  <Button
                    variant="danger"
                    size="sm"
                    type="button"
                    onClick={removeEvent}
                    disabled={saving}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() => setModalOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    type="button"
                    onClick={() => saveEvent(false)}
                    disabled={saving}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? "Saving..." : editing ? "Save" : "Create"}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Read-Only Item Inspector (Lectures, Deadlines, Google External) */}
      {inspecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-indigo-400">
                  {inspecting.source_type.replace("_", " ")}
                </div>
                <h2 className="mt-1 text-base font-semibold text-zinc-100">
                  {inspecting.title}
                </h2>
              </div>
              <button
                onClick={() => setInspecting(null)}
                className="rounded p-1 text-zinc-400 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-xs text-zinc-400">
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-zinc-500" />
                {new Date(inspecting.start_at).toLocaleString()}
              </div>
              {inspecting.location && (
                <div className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-zinc-500" />
                  {inspecting.location}
                </div>
              )}
              {inspecting.description && (
                <p className="rounded-lg bg-zinc-900 p-2.5 text-zinc-300">
                  {inspecting.description}
                </p>
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              {inspecting.source_type === "deadline" && (
                <a
                  href="/tasks"
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
                >
                  Open in Tasks <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <Button variant="secondary" size="sm" onClick={() => setInspecting(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
