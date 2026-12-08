"use client";

import React, { useEffect, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  Repeat,
  Save,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type {
  LabelRecord,
  LifeSpaceRecord,
  ProjectRecord,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from "@/lib/demo-data";

interface TaskEditorProps {
  task: TaskRecord;
  onClose: () => void;
  onChanged: () => void | Promise<void>;
}

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: "inbox", label: "Inbox" },
  { value: "upcoming", label: "Upcoming" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const PRIORITY_OPTIONS: TaskPriority[] = ["low", "medium", "high", "urgent"];

const RECURRENCE_OPTIONS = [
  { value: "", label: "Does not repeat" },
  { value: "FREQ=DAILY", label: "Every day" },
  { value: "FREQ=WEEKLY", label: "Every week" },
  { value: "FREQ=MONTHLY", label: "Every month" },
];

function toLocalInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function fromLocalInput(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

function nextHalfHour(): Date {
  const now = new Date();
  const minutes = now.getMinutes();
  const add = minutes < 30 ? 30 - minutes : 60 - minutes;
  now.setMinutes(minutes + add, 0, 0);
  return now;
}

export function TaskEditor({ task, onClose, onChanged }: TaskEditorProps) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [dueAt, setDueAt] = useState(toLocalInput(task.due_at));
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    task.estimated_minutes ? String(task.estimated_minutes) : ""
  );
  const [recurrence, setRecurrence] = useState(task.recurrence_rule ?? "");
  const [spaceId, setSpaceId] = useState(task.space_id ?? "");
  const [projectId, setProjectId] = useState(task.project_id ?? "");
  const [reminderMinutes, setReminderMinutes] = useState("");
  const [spaces, setSpaces] = useState<LifeSpaceRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [labels, setLabels] = useState<LabelRecord[]>([]);
  const [labelIds, setLabelIds] = useState(
    (task.labels ?? []).map((label) => label.id)
  );
  const [newLabel, setNewLabel] = useState("");
  const [newLabelColor, setNewLabelColor] = useState("#7B7FDA");
  const [labelError, setLabelError] = useState("");
  const [subtasks, setSubtasks] = useState(task.subtasks);
  const [newSubtask, setNewSubtask] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/v1/spaces").then((response) => response.json()),
      fetch("/api/v1/projects").then((response) => response.json()),
      fetch("/api/v1/labels").then((response) => response.json()),
    ])
      .then(([spacePayload, projectPayload, labelPayload]) => {
        if (!active) return;
        if (spacePayload.ok) setSpaces(spacePayload.data.spaces);
        if (projectPayload.ok) setProjects(projectPayload.data.projects);
        if (labelPayload.ok) setLabels(labelPayload.data.labels);
      })
      .catch(() => {
        // The task can still be edited without the optional organisation metadata.
      });
    return () => {
      active = false;
    };
  }, []);

  function toggleLabel(labelId: string) {
    setLabelIds((current) =>
      current.includes(labelId)
        ? current.filter((id) => id !== labelId)
        : [...current, labelId]
    );
  }

  async function addLabel(e: React.FormEvent) {
    e.preventDefault();
    const name = newLabel.trim();
    if (!name) return;
    setLabelError("");
    const response = await fetch("/api/v1/labels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, color_hex: newLabelColor }),
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setLabelError(json.error?.message ?? "Could not create the label.");
      return;
    }
    const label = json.data.label as LabelRecord;
    setLabels((current) =>
      [...current, label].sort((a, b) => a.name.localeCompare(b.name))
    );
    setLabelIds((current) => [...current, label.id]);
    setNewLabel("");
  }

  async function patchTask(extra?: Record<string, unknown>) {
    const payload: Record<string, unknown> = {
      title: title.trim(),
      description: description.trim() || null,
      priority,
      space_id: spaceId || null,
      project_id: projectId || null,
      estimated_minutes: estimatedMinutes ? Number(estimatedMinutes) : null,
      recurrence_rule: recurrence || null,
      label_ids: labelIds,
    };
    // Only send fields the person actually changed. Re-sending `due_at` or
    // `status` would silently rebuild the reminder with the default offset.
    if (status !== task.status) payload.status = status;
    if (dueAt !== toLocalInput(task.due_at)) {
      payload.due_at = fromLocalInput(dueAt);
    }
    if (reminderMinutes !== "") {
      payload.reminder_minutes_before = Number(reminderMinutes);
    }
    Object.assign(payload, extra);
    const response = await fetch(`/api/v1/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      throw new Error(json.error?.message ?? "Could not save the task.");
    }
    return json.data.task as TaskRecord;
  }

  async function save() {
    if (!title.trim() || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await patchTask();
      await onChanged();
      if (reminderMinutes !== "") {
        setMessage(
          `Task saved. Reminder set ${reminderMinutes === "0" ? "at the due time" : `${reminderMinutes} minutes before the due time`}.`
        );
        setReminderMinutes("");
      } else {
        setMessage("Task saved.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the task.");
    } finally {
      setBusy(false);
    }
  }

  async function complete() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/tasks/${task.id}/complete`, {
        method: "POST",
      });
      const json = await response.json();
      if (!response.ok || !json.ok) {
        throw new Error(json.error?.message ?? "Could not complete the task.");
      }
      await onChanged();
      setMessage(
        json.data.nextTask
          ? "Completed. The next recurring occurrence was created."
          : "Task completed."
      );
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not complete the task.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/tasks/${task.id}`, {
        method: "DELETE",
      });
      const json = await response.json();
      if (!response.ok || !json.ok) {
        throw new Error(json.error?.message ?? "Could not delete the task.");
      }
      await onChanged();
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete the task.");
    } finally {
      setBusy(false);
    }
  }

  async function timeBlock() {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const start = nextHalfHour();
      const minutes = estimatedMinutes ? Number(estimatedMinutes) : 60;
      const end = new Date(start.getTime() + minutes * 60000);
      const response = await fetch(`/api/v1/tasks/${task.id}/time-block`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          start_at: start.toISOString(),
          end_at: end.toISOString(),
          allow_overlap: false,
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.ok) {
        throw new Error(
          json.error?.message ??
            "Could not create a focus block. It may overlap another commitment."
        );
      }
      setMessage(
        `Focus block scheduled ${start.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })}–${end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`
      );
      await onChanged();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not create a focus block."
      );
    } finally {
      setBusy(false);
    }
  }

  async function addSubtask(e: React.FormEvent) {
    e.preventDefault();
    const text = newSubtask.trim();
    if (!text || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/tasks/${task.id}/subtasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: text }),
      });
      const json = await response.json();
      if (!response.ok || !json.ok) {
        throw new Error(json.error?.message ?? "Could not add the subtask.");
      }
      setSubtasks(json.data.task.subtasks);
      setNewSubtask("");
      await onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add the subtask.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleSubtask(subtaskId: string, isCompleted: boolean) {
    setError("");
    const response = await fetch(`/api/v1/tasks/${task.id}/subtasks`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subtask_id: subtaskId, is_completed: isCompleted }),
    });
    const json = await response.json();
    if (response.ok && json.ok) {
      setSubtasks(json.data.task.subtasks);
      await onChanged();
    } else {
      setError(json.error?.message ?? "Could not update the subtask.");
    }
  }

  async function deleteSubtask(subtaskId: string) {
    setError("");
    const response = await fetch(
      `/api/v1/tasks/${task.id}/subtasks?subtask_id=${encodeURIComponent(subtaskId)}`,
      { method: "DELETE" }
    );
    const json = await response.json();
    if (response.ok && json.ok) {
      setSubtasks(json.data.task.subtasks);
      await onChanged();
    } else {
      setError(json.error?.message ?? "Could not delete the subtask.");
    }
  }

  return (
    <div className="nv-modal-backdrop fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 pt-16">
      <div className="nv-modal-panel w-full max-w-2xl rounded-2xl p-5">
        <div aria-hidden className="nv-modal-aura" />
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Edit task</h2>
            <div className="mt-1 flex items-center gap-2">
              <Badge>{task.status.replace("_", " ")}</Badge>
              <Badge>{task.priority}</Badge>
              {task.course_code && (
                <Badge className="border-emerald-500/30 text-emerald-300">
                  {task.course_code}
                </Badge>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:text-zinc-100"
            aria-label="Close task editor"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <label className="block space-y-1 text-xs text-zinc-400">
            Title
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <label className="block space-y-1 text-xs text-zinc-400">
            Description
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-zinc-400">
              Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-zinc-400">
              Priority
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
              >
                {PRIORITY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-zinc-400">
              Life space
              <select
                value={spaceId}
                onChange={(e) => setSpaceId(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
              >
                <option value="">No space</option>
                {spaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-zinc-400">
              Project
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
              >
                <option value="">No project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-zinc-400">
              Due
              <input
                type="datetime-local"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
              />
            </label>
            <label className="space-y-1 text-xs text-zinc-400">
              Estimated minutes
              <input
                type="number"
                min={5}
                max={1440}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="60"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
              />
            </label>
            <label className="space-y-1 text-xs text-zinc-400">
              Repeat
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
              >
                {RECURRENCE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
                {recurrence &&
                  !RECURRENCE_OPTIONS.some((option) => option.value === recurrence) && (
                    <option value={recurrence}>{recurrence}</option>
                  )}
              </select>
            </label>
            <label className="space-y-1 text-xs text-zinc-400">
              Reminder
              <select
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
              >
                <option value="">Use default reminder</option>
                <option value="0">At due time</option>
                <option value="5">5 minutes before</option>
                <option value="15">15 minutes before</option>
                <option value="30">30 minutes before</option>
                <option value="60">1 hour before</option>
                <option value="1440">1 day before</option>
              </select>
            </label>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
              <Tag className="h-3.5 w-3.5 text-indigo-400" />
              Labels
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {labels.map((label) => {
                const selected = labelIds.includes(label.id);
                return (
                  <button
                    key={label.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleLabel(label.id)}
                    className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors"
                    style={{
                      borderColor: selected ? label.color_hex : "var(--border-subtle)",
                      backgroundColor: selected ? `${label.color_hex}22` : "transparent",
                      color: selected ? label.color_hex : "var(--text-muted)",
                    }}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: label.color_hex }}
                    />
                    {label.name}
                  </button>
                );
              })}
              {labels.length === 0 && (
                <span className="text-xs text-zinc-500">No labels yet.</span>
              )}
            </div>
            <form onSubmit={addLabel} className="mt-2 flex gap-2">
              <input
                type="color"
                value={newLabelColor}
                onChange={(e) => setNewLabelColor(e.target.value)}
                aria-label="New label colour"
                className="h-8 w-9 cursor-pointer rounded border border-zinc-800 bg-zinc-950"
              />
              <input
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="New label..."
                aria-label="New label name"
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
              <Button type="submit" size="sm" variant="secondary" disabled={busy}>
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </form>
            {labelError && <p className="mt-1 text-xs text-rose-400">{labelError}</p>}
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
              <Repeat className="h-3.5 w-3.5 text-indigo-400" />
              Subtasks
            </div>
            <ul className="mt-2 space-y-1.5">
              {subtasks.map((subtask) => (
                <li
                  key={subtask.id}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <label className="flex flex-1 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={subtask.is_completed}
                      onChange={(e) => toggleSubtask(subtask.id, e.target.checked)}
                      className="h-3.5 w-3.5 accent-indigo-600"
                    />
                    <span
                      className={
                        subtask.is_completed
                          ? "text-zinc-500 line-through"
                          : "text-zinc-200"
                      }
                    >
                      {subtask.title}
                    </span>
                  </label>
                  <button
                    onClick={() => deleteSubtask(subtask.id)}
                    className="text-zinc-500 hover:text-rose-400"
                    aria-label={`Delete subtask ${subtask.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
              {subtasks.length === 0 && (
                <li className="text-xs text-zinc-500">No subtasks yet.</li>
              )}
            </ul>
            <form onSubmit={addSubtask} className="mt-2 flex gap-2">
              <input
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                placeholder="Add a subtask..."
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
              <Button type="submit" size="sm" variant="secondary" disabled={busy}>
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </form>
          </div>

          {message && <p className="text-xs text-emerald-400">{message}</p>}
          {error && <p className="text-xs text-rose-400">{error}</p>}

          <div className="flex flex-col gap-2 border-t border-zinc-800 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Button
                variant="danger"
                size="sm"
                onClick={remove}
                disabled={busy}
                type="button"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
              {task.status !== "completed" && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={complete}
                  disabled={busy}
                  type="button"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={timeBlock}
                disabled={busy}
                type="button"
                title="Schedule the next available focus block"
              >
                <Clock className="h-3.5 w-3.5" /> Focus block
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={onClose} type="button">
                Cancel
              </Button>
              <Button size="sm" onClick={save} disabled={busy || !title.trim()} type="button">
                <Save className="h-3.5 w-3.5" />
                {busy ? "Saving…" : "Save task"}
              </Button>
            </div>
          </div>
          <p className="flex items-center gap-1 text-[11px] text-zinc-500">
            <CalendarClock className="h-3 w-3" /> Focus blocks are added to your unified
            calendar and checked for conflicts.
          </p>
        </div>
      </div>
    </div>
  );
}
