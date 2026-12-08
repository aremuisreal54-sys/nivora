"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Clock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getClientDatabaseStatus } from "@/lib/client-database-status";
import {
  isActiveReminder,
  isDueReminder,
  reminderTargetLabel,
  reminderTimingLabel,
} from "@/lib/reminder-status";

interface ReminderInboxItem {
  id: string;
  target_type: "task" | "event" | "assignment" | "exam";
  target_id: string;
  remind_at: string;
  channel: "in_app" | "web_push" | "email";
  status: "pending" | "queued" | "sent" | "dismissed" | "failed";
  title: string;
  link: string;
  target_at: string | null;
}

export function NotificationBell() {
  const [items, setItems] = useState<ReminderInboxItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [databaseAvailable, setDatabaseAvailable] = useState<boolean | null>(
    null
  );
  const [dismissing, setDismissing] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      // Deliver anything that has come due while the app has been open.
      await fetch("/api/v1/notifications/dispatch", {
        method: "POST",
        cache: "no-store",
      });
      const response = await fetch("/api/v1/notifications/inbox", {
        cache: "no-store",
      });
      const payload = await response.json();
      if (payload?.ok) {
        setItems(payload.data.reminders ?? []);
      }
    } catch {
      // Offline or unconfigured: keep the last known inbox.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getClientDatabaseStatus().then((status) => {
      if (!active) return;
      // Only poll when the workspace is usable; "not_ready", "unknown", and
      // offline probes would otherwise fire requests that all fail.
      const available = status === "ready" || status === "demo";
      setDatabaseAvailable(available);
      // Do not show a spinner forever while the schema is missing.
      if (!available) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (databaseAvailable !== true) return;
    refresh();
    const interval = window.setInterval(refresh, 60000);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [databaseAvailable, refresh]);

  async function dismiss(id: string) {
    setDismissing(id);
    setItems((current) => current.filter((item) => item.id !== id));
    try {
      await fetch(`/api/v1/reminders/${id}/dismiss`, { method: "POST" });
    } catch {
      await refresh();
    } finally {
      setDismissing(null);
    }
  }

  async function dismissAll(ids: string[]) {
    setItems((current) => current.filter((item) => !ids.includes(item.id)));
    await Promise.all(
      ids.map((id) =>
        fetch(`/api/v1/reminders/${id}/dismiss`, { method: "POST" }).catch(
          () => undefined
        )
      )
    );
  }

  const active = items.filter((item) => isActiveReminder(item.status));
  const due = active.filter((item) => isDueReminder(item.remind_at));
  const upcoming = active.filter((item) => !isDueReminder(item.remind_at));
  const badge = due.length;

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="sm"
        className="nv-bell-ring relative"
        onClick={() => setOpen((current) => !current)}
        aria-label={
          badge > 0
            ? `Reminders, ${badge} due now`
            : `Reminders, ${active.length} active`
        }
        aria-expanded={open}
        title="Reminders"
      >
        <Bell className="h-4 w-4" />
        {badge > 0 && (
          <span className="nv-pop absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-semibold leading-none text-white ring-2 ring-[var(--bg-surface)]">
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </Button>

      {open && (
        <>
          <button
            type="button"
            aria-hidden
            tabIndex={-1}
            className="fixed inset-0 z-40 cursor-default bg-transparent"
            onClick={() => setOpen(false)}
          />
          <div className="nv-dropdown-enter absolute right-0 z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400 to-transparent" />
            <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <Bell className="h-3.5 w-3.5 text-indigo-400" />
                <span className="text-xs font-semibold text-zinc-100">
                  Reminders
                </span>
                {due.length > 0 && (
                  <span className="rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-300">
                    {due.length} due
                  </span>
                )}
              </div>
              {active.length > 0 && (
                <button
                  type="button"
                  onClick={() => dismissAll(active.map((item) => item.id))}
                  className="inline-flex items-center gap-1 text-[10px] text-zinc-500 hover:text-zinc-200"
                >
                  <CheckCheck className="h-3 w-3" />
                  Clear all
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto">
              {loading ? (
                <p className="px-3 py-6 text-center text-xs text-zinc-500">
                  Loading reminders…
                </p>
              ) : databaseAvailable === false ? (
                <div className="px-4 py-7 text-center">
                  <Clock className="mx-auto h-5 w-5 text-zinc-600" />
                  <p className="mt-2 text-xs text-zinc-400">
                    Reminders need the workspace database.
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-600">
                    Run supabase/setup.sql, then reload.
                  </p>
                </div>
              ) : active.length === 0 ? (
                <div className="px-4 py-7 text-center">
                  <Clock className="mx-auto h-5 w-5 text-zinc-600" />
                  <p className="mt-2 text-xs text-zinc-400">You&apos;re all clear.</p>
                  <p className="mt-0.5 text-[11px] text-zinc-600">
                    Reminders for tasks, events, and exams appear here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-zinc-800/80">
                  {active.map((item) => {
                    const isDue = isDueReminder(item.remind_at);
                    return (
                      <li key={item.id} className="flex items-start gap-2 px-3 py-2.5">
                        <Link
                          href={item.link}
                          onClick={() => setOpen(false)}
                          className="min-w-0 flex-1"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                "h-1.5 w-1.5 shrink-0 rounded-full",
                                isDue ? "bg-rose-400" : "bg-indigo-400"
                              )}
                            />
                            <span className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                              {reminderTargetLabel(item.target_type)}
                            </span>
                            {isDue && (
                              <span className="text-[10px] font-medium text-rose-300">
                                Due now
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-xs font-medium text-zinc-200">
                            {item.title}
                          </div>
                          <div className="mt-0.5 text-[10px] text-zinc-500">
                            {reminderTimingLabel(item.remind_at)}
                            {item.channel !== "in_app"
                              ? ` · ${item.channel.replace("_", " ")}`
                              : ""}
                          </div>
                        </Link>
                        <button
                          type="button"
                          onClick={() => dismiss(item.id)}
                          disabled={dismissing === item.id}
                          aria-label={`Dismiss reminder for ${item.title}`}
                          className="mt-0.5 rounded p-1 text-zinc-600 hover:text-rose-300 disabled:opacity-40"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {upcoming.length > 0 && due.length > 0 && (
              <div className="border-t border-zinc-800 px-3 py-2 text-[10px] text-zinc-500">
                {upcoming.length} upcoming reminder
                {upcoming.length === 1 ? "" : "s"} scheduled.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
