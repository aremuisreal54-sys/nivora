"use client";

import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, Columns3, List, Pencil, Plus } from "lucide-react";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TaskEditor } from "@/components/tasks/task-editor";
import { filterTasksByLabel, filterTasksBySpace } from "@/lib/task-filters";
import type {
  LabelRecord,
  LifeSpaceRecord,
  ProjectRecord,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from "@/lib/demo-data";

const STATUSES: { key: TaskStatus; label: string }[] = [
  { key: "inbox", label: "Inbox" },
  { key: "upcoming", label: "Upcoming" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
];

const PRIORITIES: TaskPriority[] = ["low", "medium", "high", "urgent"];

export default function TasksPage() {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [spaces, setSpaces] = useState<LifeSpaceRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [labels, setLabels] = useState<LabelRecord[]>([]);
  const [view, setView] = useState<"list" | "board">("list");
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState<TaskPriority>("medium");
  const [newDue, setNewDue] = useState("");
  const [newSpace, setNewSpace] = useState("");
  const [spaceFilter, setSpaceFilter] = useState("");
  const [labelFilter, setLabelFilter] = useState("");
  const [selectedTask, setSelectedTask] = useState<TaskRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const filterInitialised = useRef(false);

  async function loadTasks() {
    const res = await fetch("/api/v1/tasks");
    const json = await res.json().catch(() => null);
    if (json?.ok) {
      const next = json.data.tasks as TaskRecord[];
      setTasks(next);
      setError("");
      setSelectedTask((current) =>
        current ? next.find((task) => task.id === current.id) ?? null : null
      );
    } else {
      setError(json?.error?.message ?? "Could not load tasks.");
    }
    setLoading(false);
  }

  async function loadMeta() {
    const [spaceRes, projectRes, labelRes] = await Promise.all([
      fetch("/api/v1/spaces"),
      fetch("/api/v1/projects"),
      fetch("/api/v1/labels"),
    ]);
    const [spaceJson, projectJson, labelJson] = await Promise.all([
      spaceRes.json(),
      projectRes.json(),
      labelRes.json(),
    ]);
    if (spaceJson.ok) setSpaces(spaceJson.data.spaces);
    if (projectJson.ok) setProjects(projectJson.data.projects);
    if (labelJson.ok) setLabels(labelJson.data.labels);
  }

  useEffect(() => {
    loadTasks();
    loadMeta();
  }, []);

  useEffect(() => {
    if (filterInitialised.current) return;
    const params = new URLSearchParams(window.location.search);
    const requestedSpace = params.get("space");
    const requestedLabel = params.get("label_id");
    if (requestedSpace && spaces.some((space) => space.id === requestedSpace)) {
      setSpaceFilter(requestedSpace);
      setNewSpace(requestedSpace);
    }
    if (requestedLabel && labels.some((label) => label.id === requestedLabel)) {
      setLabelFilter(requestedLabel);
    }
    if (spaces.length > 0 || labels.length > 0) {
      filterInitialised.current = true;
    }
  }, [spaces, labels]);

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setError("");
    const response = await fetch("/api/v1/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle.trim(),
        status: "inbox",
        priority: newPriority,
        space_id: newSpace || null,
        due_at: newDue ? new Date(newDue).toISOString() : null,
      }),
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not create the task.");
      return;
    }
    setNewTitle("");
    setNewDue("");
    setNewPriority("medium");
    setShowAddForm(false);
    await loadTasks();
  }

  async function updateStatus(id: string, status: TaskStatus) {
    setError("");
    const res =
      status === "completed"
        ? await fetch(`/api/v1/tasks/${id}/complete`, { method: "POST" })
        : await fetch(`/api/v1/tasks/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status }),
          });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setError(json?.error?.message ?? "Could not update task status.");
      return;
    }
    await loadTasks();
  }

  const visibleTasks = filterTasksByLabel(
    filterTasksBySpace(tasks, spaceFilter || null),
    labelFilter || null
  );
  const filterName = spaces.find((space) => space.id === spaceFilter)?.name;
  const activeLabel = labels.find((label) => label.id === labelFilter);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Task Management</h1>
          <p className="text-sm text-zinc-400">
            Organize tasks by status, priority, life space, and subtasks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => setShowAddForm((open) => !open)}
            aria-expanded={showAddForm}
          >
            <Plus className="h-3.5 w-3.5" />
            {showAddForm ? "Hide form" : "Add task"}
          </Button>
          <Button
            variant={view === "list" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setView("list")}
          >
            <List className="h-3.5 w-3.5" />
            List
          </Button>
          <Button
            variant={view === "board" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setView("board")}
          >
            <Columns3 className="h-3.5 w-3.5" />
            Board
          </Button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={addTask}
          className="nv-pop flex flex-col gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3 sm:flex-row sm:items-center"
        >
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Add a new task..."
            autoFocus
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
          />
          <select
            value={newSpace}
            onChange={(e) => setNewSpace(e.target.value)}
            aria-label="Life space"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-sm text-zinc-200"
          >
            <option value="">No space</option>
            {spaces.map((space) => (
              <option key={space.id} value={space.id}>
                {space.name}
              </option>
            ))}
          </select>
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
            aria-label="Priority"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-sm text-zinc-200"
          >
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {priority}
              </option>
            ))}
          </select>
          <input
            type="datetime-local"
            value={newDue}
            onChange={(e) => setNewDue(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-sm text-zinc-200"
            aria-label="Optional due date"
          />
          <Button type="submit">
            <Plus className="h-4 w-4" /> Create Task
          </Button>
        </form>
      )}

      {error && <p className="text-xs text-rose-400">{error}</p>}

      {spaces.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSpaceFilter("");
              setNewSpace("");
            }}
            className={`rounded-full border px-3 py-1 text-xs transition-colors ${
              spaceFilter === ""
                ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-300"
                : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            All spaces
          </button>
          {spaces.map((space) => (
            <button
              key={space.id}
              type="button"
              onClick={() => {
                setSpaceFilter(space.id);
                setNewSpace(space.id);
              }}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors ${
                spaceFilter === space.id
                  ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-300"
                  : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: space.color_hex }}
              />
              {space.name}
            </button>
          ))}
          {spaceFilter && (
            <span className="ml-1 text-xs text-zinc-500">
              {visibleTasks.length} task{visibleTasks.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
      )}

      {labels.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLabelFilter("")}
            className={`rounded-full border px-3 py-1 text-xs transition-colors ${
              labelFilter === ""
                ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-300"
                : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            All labels
          </button>
          {labels.map((label) => {
            const selected = labelFilter === label.id;
            return (
              <button
                key={label.id}
                type="button"
                onClick={() => setLabelFilter(selected ? "" : label.id)}
                className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors"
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
          {labelFilter && (
            <span className="ml-1 text-xs text-zinc-500">
              {visibleTasks.length} task{visibleTasks.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
      )}

      {loading ? (
        <Card className="py-10 text-center text-sm text-zinc-500">Loading tasks…</Card>
      ) : view === "list" ? (
        <Card className="space-y-2">
          {!error && visibleTasks.length === 0 && (
            <p className="py-8 text-center text-sm text-zinc-500">
              {activeLabel
                ? `No tasks labelled ${activeLabel.name}${filterName ? ` in ${filterName}` : ""} yet.`
                : filterName
                  ? `No tasks in ${filterName} yet. Create one above or press ⌘K.`
                  : "No tasks yet. Create one above or press ⌘K."}
            </p>
          )}
          {visibleTasks.map((t) => {
            const space = spaces.find((item) => item.id === t.space_id);
            const project = projects.find((item) => item.id === t.project_id);
            return (
            <div
              key={t.id}
              className="nv-hover-lift flex flex-col gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-3 hover:border-indigo-500/30 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <button
                  onClick={() =>
                    updateStatus(
                      t.id,
                      t.status === "completed" ? "upcoming" : "completed"
                    )
                  }
                  className="mt-0.5"
                  aria-label={
                    t.status === "completed"
                      ? `Reopen ${t.title}`
                      : `Complete ${t.title}`
                  }
                >
                  <CheckCircle2
                    className={
                      t.status === "completed"
                        ? "h-4 w-4 text-emerald-400"
                        : "h-4 w-4 text-zinc-500 hover:text-indigo-400"
                    }
                  />
                </button>
                <div>
                  <div
                    className={
                      t.status === "completed"
                        ? "text-sm text-zinc-500 line-through"
                        : "text-sm font-medium text-zinc-100"
                    }
                  >
                    {t.title}
                  </div>
                  {t.description && (
                    <p className="mt-0.5 text-xs text-zinc-400">{t.description}</p>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    {t.due_at && <span>Due {new Date(t.due_at).toLocaleString()}</span>}
                    {t.recurrence_rule && <span>Repeats</span>}
                    {t.subtasks.length > 0 && (
                      <span>
                        Subtasks: {t.subtasks.filter((s) => s.is_completed).length}/
                        {t.subtasks.length} done
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {space && (
                  <Badge className="gap-1.5">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: space.color_hex }}
                    />
                    {space.name}
                  </Badge>
                )}
                {project && (
                  <Badge className="max-w-[10rem] truncate">{project.title}</Badge>
                )}
                {(t.labels ?? []).map((label) => (
                  <Badge
                    key={label.id}
                    style={{ borderColor: `${label.color_hex}55`, color: label.color_hex }}
                  >
                    {label.name}
                  </Badge>
                ))}
                {t.course_code && (
                  <Badge className="border-emerald-500/30 text-emerald-300">
                    {t.course_code}
                  </Badge>
                )}
                <Badge>{t.priority}</Badge>
                <Badge>{t.status.replace("_", " ")}</Badge>
                <button
                  onClick={() => setSelectedTask(t)}
                  className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                  aria-label={`Edit ${t.title}`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            );
          })}
        </Card>
      ) : (
        <div className="nv-stagger-children grid grid-cols-1 gap-4 md:grid-cols-4">
          {STATUSES.map((col) => (
            <Card key={col.key} className="space-y-3 bg-zinc-950">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  {col.label}
                </span>
                <Badge>
                  {visibleTasks.filter((t) => t.status === col.key).length}
                </Badge>
              </div>
              <div className="space-y-2">
                {visibleTasks
                  .filter((t) => t.status === col.key)
                  .map((t) => {
                    const space = spaces.find((item) => item.id === t.space_id);
                    return (
                    <div
                      key={t.id}
                      className="nv-hover-lift rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5 text-xs hover:border-indigo-500/30"
                    >
                      <div className="font-medium text-zinc-100">{t.title}</div>
                      {space && (
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: space.color_hex }}
                          />
                          {space.name}
                        </div>
                      )}
                      {(t.labels ?? []).length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {(t.labels ?? []).map((label) => (
                            <span
                              key={label.id}
                              className="rounded px-1.5 py-0.5 text-xs"
                              style={{
                                backgroundColor: `${label.color_hex}22`,
                                color: label.color_hex,
                              }}
                            >
                              {label.name}
                            </span>
                          ))}
                        </div>
                      )}
                      {t.due_at && (
                        <div className="mt-1 text-xs text-zinc-500">
                          Due {new Date(t.due_at).toLocaleDateString()}
                        </div>
                      )}
                      <div className="mt-2 flex items-center justify-between text-zinc-500">
                        <span>{t.priority}</span>
                        <div className="flex items-center gap-2">
                          {col.key !== "completed" && (
                            <button
                              onClick={() => updateStatus(t.id, "completed")}
                              className="text-indigo-400 hover:underline"
                            >
                              Complete
                            </button>
                          )}
                          <button
                            onClick={() => setSelectedTask(t)}
                            className="text-zinc-400 hover:text-zinc-100"
                            aria-label={`Edit ${t.title}`}
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                    );
                  })}
              </div>
            </Card>
          ))}
        </div>
      )}

      {selectedTask && (
        <TaskEditor
          key={selectedTask.id}
          task={selectedTask}
          onClose={() => setSelectedTask(null)}
          onChanged={loadTasks}
        />
      )}
    </div>
  );
}
