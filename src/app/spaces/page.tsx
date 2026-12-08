"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Badge, Card } from "@/components/ui/card";
import { Button, buttonClasses } from "@/components/ui/button";
import { SpaceIcon } from "@/components/spaces/space-icon";
import { DailyActivityTracker } from "@/components/spaces/daily-activity-tracker";
import { SPACE_ICONS } from "@/lib/space-icons";
import type {
  LifeSpaceRecord,
  ProjectRecord,
  TaskRecord,
} from "@/lib/demo-data";

interface SpaceDraft {
  name: string;
  color_hex: string;
  icon: string;
}

const DEFAULT_DRAFT: SpaceDraft = {
  name: "",
  color_hex: "#7B7FDA",
  icon: "layers",
};

function spaceIconLabel(icon: string): string {
  return icon.replace("-", " ");
}

export default function SpacesPage() {
  const [spaces, setSpaces] = useState<LifeSpaceRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [draft, setDraft] = useState<SpaceDraft>(DEFAULT_DRAFT);
  const [editing, setEditing] = useState<(SpaceDraft & { id: string }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const [spaceRes, taskRes, projectRes] = await Promise.all([
      fetch("/api/v1/spaces"),
      fetch("/api/v1/tasks"),
      fetch("/api/v1/projects"),
    ]);
    const [spaceJson, taskJson, projectJson] = await Promise.all([
      spaceRes.json(),
      taskRes.json(),
      projectRes.json(),
    ]);
    if (spaceJson.ok) {
      setSpaces(spaceJson.data.spaces);
      setError("");
    } else {
      setError(spaceJson.error?.message ?? "Could not load life spaces.");
    }
    if (taskJson.ok) setTasks(taskJson.data.tasks);
    if (projectJson.ok) setProjects(projectJson.data.projects);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim() || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/v1/spaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name.trim(),
          color_hex: draft.color_hex,
          icon: draft.icon,
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.ok) {
        throw new Error(json.error?.message ?? "Could not create the life space.");
      }
      setDraft(DEFAULT_DRAFT);
      setMessage("Life space created.");
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not create the life space."
      );
    } finally {
      setBusy(false);
    }
  }

  function startEdit(space: LifeSpaceRecord) {
    setEditing({
      id: space.id,
      name: space.name,
      color_hex: space.color_hex,
      icon: space.icon,
    });
    setError("");
    setMessage("");
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !editing.name.trim() || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/v1/spaces/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editing.name.trim(),
          color_hex: editing.color_hex,
          icon: editing.icon,
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.ok) {
        throw new Error(json.error?.message ?? "Could not update the life space.");
      }
      setEditing(null);
      setMessage("Life space updated.");
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not update the life space."
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(space: LifeSpaceRecord) {
    const activeTasks = tasks.filter(
      (task) =>
        task.space_id === space.id &&
        task.status !== "completed" &&
        task.status !== "cancelled"
    ).length;
    const detail =
      activeTasks > 0
        ? ` ${activeTasks} active task${activeTasks === 1 ? "" : "s"} and any linked projects will be moved to “No space”.`
        : " Any linked projects will be moved to “No space”.";
    if (!window.confirm(`Delete “${space.name}”?${detail}`)) return;

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/v1/spaces/${space.id}`, {
        method: "DELETE",
      });
      const json = await response.json();
      if (!response.ok || !json.ok) {
        throw new Error(json.error?.message ?? "Could not delete the life space.");
      }
      if (editing?.id === space.id) setEditing(null);
      setMessage("Life space deleted.");
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not delete the life space."
      );
    } finally {
      setBusy(false);
    }
  }

  function countsFor(spaceId: string) {
    return {
      tasks: tasks.filter(
        (task) =>
          task.space_id === spaceId &&
          task.status !== "completed" &&
          task.status !== "cancelled"
      ).length,
      projects: projects.filter(
        (project) => project.space_id === spaceId && project.status === "active"
      ).length,
    };
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Life Spaces</h1>
          <p className="text-sm text-zinc-400">
            Give every task, project, and note a home. Spaces keep academics,
            work, health, and personal life separate without splitting your day.
          </p>
        </div>
        <Badge>{spaces.length} spaces</Badge>
      </div>

      <DailyActivityTracker />

      <Card>
        <form onSubmit={create} className="grid gap-2 sm:grid-cols-[1fr_10rem_auto_auto]">
          <input
            value={draft.name}
            onChange={(e) => setDraft((current) => ({ ...current, name: e.target.value }))}
            placeholder="New life space name"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
          />
          <select
            value={draft.icon}
            onChange={(e) => setDraft((current) => ({ ...current, icon: e.target.value }))}
            aria-label="Space icon"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
          >
            {SPACE_ICONS.map((icon) => (
              <option key={icon} value={icon}>
                {spaceIconLabel(icon)}
              </option>
            ))}
          </select>
          <input
            type="color"
            value={draft.color_hex}
            onChange={(e) =>
              setDraft((current) => ({ ...current, color_hex: e.target.value }))
            }
            aria-label="Space colour"
            className="h-9 w-12 rounded border border-zinc-800 bg-zinc-900"
          />
          <Button type="submit" disabled={busy || !draft.name.trim()}>
            <Plus className="h-4 w-4" /> Add space
          </Button>
        </form>
        {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
        {message && <p className="mt-2 text-xs text-emerald-400">{message}</p>}
      </Card>

      {loading ? (
        <Card className="py-10 text-center text-sm text-zinc-500">
          Loading life spaces…
        </Card>
      ) : spaces.length === 0 && !error ? (
        <Card className="py-10 text-center text-sm text-zinc-500">
          No life spaces yet. Create your first one above.
        </Card>
      ) : (
        <div className="nv-stagger-children grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {spaces.map((space) => {
            const counts = countsFor(space.id);
            const isEditing = editing?.id === space.id;
            return (
              <Card key={space.id} className="flex flex-col gap-4">
                {isEditing && editing ? (
                  <form onSubmit={saveEdit} className="space-y-3">
                    <input
                      value={editing.name}
                      onChange={(e) =>
                        setEditing((current) =>
                          current ? { ...current, name: e.target.value } : current
                        )
                      }
                      aria-label="Life space name"
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <select
                        value={editing.icon}
                        onChange={(e) =>
                          setEditing((current) =>
                            current ? { ...current, icon: e.target.value } : current
                          )
                        }
                        aria-label="Life space icon"
                        className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                      >
                        {SPACE_ICONS.map((icon) => (
                          <option key={icon} value={icon}>
                            {spaceIconLabel(icon)}
                          </option>
                        ))}
                      </select>
                      <input
                        type="color"
                        value={editing.color_hex}
                        onChange={(e) =>
                          setEditing((current) =>
                            current ? { ...current, color_hex: e.target.value } : current
                          )
                        }
                        aria-label="Life space colour"
                        className="h-9 w-12 rounded border border-zinc-800 bg-zinc-900"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditing(null)}
                        disabled={busy}
                      >
                        <X className="h-3.5 w-3.5" /> Cancel
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={busy || !editing.name.trim()}
                      >
                        <Check className="h-3.5 w-3.5" /> Save
                      </Button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                          style={{
                            backgroundColor: `${space.color_hex}1f`,
                            color: space.color_hex,
                          }}
                        >
                          <SpaceIcon icon={space.icon} className="h-5 w-5" />
                        </div>
                        <div>
                          <h2 className="text-sm font-semibold text-zinc-100">
                            {space.name}
                          </h2>
                          <p className="text-[11px] text-zinc-500">
                            /{space.slug}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(space)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                          aria-label={`Edit ${space.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(space)}
                          disabled={busy}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
                          aria-label={`Delete ${space.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs text-zinc-400">
                      <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1">
                        {counts.tasks} active task{counts.tasks === 1 ? "" : "s"}
                      </span>
                      <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1">
                        {counts.projects} project{counts.projects === 1 ? "" : "s"}
                      </span>
                    </div>

                    <Link
                      href={`/tasks?space=${encodeURIComponent(space.id)}`}
                      className={buttonClasses({
                        variant: "secondary",
                        size: "sm",
                        className: "w-full justify-center",
                      })}
                    >
                      Open tasks
                    </Link>
                  </>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Card className="border-indigo-500/20 bg-indigo-500/5">
        <div className="text-sm font-medium text-zinc-100">How spaces are used</div>
        <p className="mt-1 text-xs leading-relaxed text-zinc-400">
          Every task and project can belong to one life space. NOVA uses those
          boundaries when it plans your day, so an academic deadline does not get
          scheduled during health or personal time. Deleting a space keeps its
          tasks and projects — they simply move to “No space”.
        </p>
      </Card>
    </div>
  );
}
