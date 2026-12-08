"use client";

import React, { useEffect, useState } from "react";
import {
  CalendarDays,
  Command,
  ListTodo,
  Plus,
  Sparkles,
  StickyNote,
  X,
} from "lucide-react";
import { useUIStore } from "@/lib/store/ui-store";
import { Button } from "@/components/ui/button";

type CaptureMode = "task" | "event" | "note" | "nova";

const MODES: { id: CaptureMode; label: string; icon: React.ReactNode }[] = [
  { id: "task", label: "Task", icon: <ListTodo className="h-3.5 w-3.5" /> },
  { id: "event", label: "Event", icon: <CalendarDays className="h-3.5 w-3.5" /> },
  { id: "note", label: "Note", icon: <StickyNote className="h-3.5 w-3.5" /> },
  { id: "nova", label: "Ask NOVA", icon: <Sparkles className="h-3.5 w-3.5" /> },
];

function localInputValue(date: Date): string {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function toIso(value: string): string | undefined {
  return value ? new Date(value).toISOString() : undefined;
}

export function QuickCaptureModal() {
  const {
    quickCaptureOpen,
    setQuickCaptureOpen,
    setNovaDrawerOpen,
    setNovaDraft,
  } = useUIStore();

  const [mode, setMode] = useState<CaptureMode>("task");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuickCaptureOpen(!quickCaptureOpen);
      }
      if (event.key === "Escape" && quickCaptureOpen) {
        setQuickCaptureOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [quickCaptureOpen, setQuickCaptureOpen]);

  useEffect(() => {
    if (!quickCaptureOpen) return;
    setTitle("");
    setBody("");
    setError("");
    setMode("task");
    const start = new Date(Date.now() + 3600000);
    const end = new Date(Date.now() + 7200000);
    setStartAt(localInputValue(start));
    setEndAt(localInputValue(end));
  }, [quickCaptureOpen]);

  if (!quickCaptureOpen) return null;

  async function post(path: string, payload: unknown) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      throw new Error(json.error?.message ?? "Could not save.");
    }
    return json.data;
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    const text = title.trim();
    if (!text || saving) return;
    setSaving(true);
    setError("");

    try {
      if (mode === "task") {
        await post("/api/v1/tasks", {
          title: text,
          priority,
          status: "inbox",
        });
      } else if (mode === "event") {
        await post("/api/v1/calendar/unified", {
          title: text,
          category: "personal",
          start_at: toIso(startAt),
          end_at: toIso(endAt),
          location: location.trim() || null,
        });
      } else if (mode === "note") {
        await post("/api/v1/notes", {
          title: text,
          content_markdown: body.trim(),
          note_type: "quick",
        });
      } else {
        setNovaDraft(text);
        setQuickCaptureOpen(false);
        setNovaDrawerOpen(true);
        return;
      }
      setQuickCaptureOpen(false);
      window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="nv-modal-backdrop fixed inset-0 z-50 flex items-start justify-center pt-24">
      <div className="nv-modal-panel w-full max-w-lg rounded-2xl p-4">
        <div aria-hidden className="nv-modal-aura" />
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
            <Command className="h-3.5 w-3.5 text-indigo-400" />
            Quick Capture
          </div>
          <button
            onClick={() => setQuickCaptureOpen(false)}
            className="text-zinc-500 hover:text-zinc-200"
            aria-label="Close quick capture"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {MODES.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                setMode(option.id);
                setError("");
              }}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition ${
                mode === option.id
                  ? "bg-indigo-500/15 text-indigo-200 ring-1 ring-indigo-500/40"
                  : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {option.icon}
              {option.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleCreate} className="mt-3 space-y-3">
          <input
            autoFocus
            value={title}
            onChange={(change) => setTitle(change.target.value)}
            placeholder={
              mode === "event"
                ? "e.g., Physics tutoring session..."
                : mode === "note"
                  ? "e.g., Joint reaction force equations..."
                  : mode === "nova"
                    ? "e.g., Plan my day around lectures..."
                    : "e.g., Submit BME 303 report by Friday 5 PM..."
            }
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
          />

          {mode === "task" && (
            <select
              value={priority}
              onChange={(change) =>
                setPriority(change.target.value as typeof priority)
              }
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <option value="low">Low priority</option>
              <option value="medium">Medium priority</option>
              <option value="high">High priority</option>
              <option value="urgent">Urgent</option>
            </select>
          )}

          {mode === "event" && (
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="space-y-1 text-xs text-zinc-400">
                Starts
                <input
                  type="datetime-local"
                  value={startAt}
                  onChange={(change) => setStartAt(change.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
                />
              </label>
              <label className="space-y-1 text-xs text-zinc-400">
                Ends
                <input
                  type="datetime-local"
                  value={endAt}
                  onChange={(change) => setEndAt(change.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
                />
              </label>
              <input
                value={location}
                onChange={(change) => setLocation(change.target.value)}
                placeholder="Location (optional)"
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 sm:col-span-2"
              />
            </div>
          )}

          {mode === "note" && (
            <textarea
              value={body}
              onChange={(change) => setBody(change.target.value)}
              placeholder="Write a quick note (Markdown supported)..."
              rows={3}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
          )}

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-500">
              {mode === "nova" ? "Opens in the NOVA drawer" : "Press Enter to save"}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setQuickCaptureOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                <Plus className="h-3.5 w-3.5" />
                {saving ? "Saving..." : mode === "nova" ? "Ask NOVA" : `Add ${MODES.find((item) => item.id === mode)?.label}`}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
