"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Columns3,
  FolderKanban,
  List,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { ProjectRecord } from "@/lib/demo-data";

type ProjectStatus = ProjectRecord["status"];
type MilestoneRecord = ProjectRecord["milestones"][number];
type ViewMode = "board" | "list";
type MilestoneEditField = "title" | "due_date";

const STATUSES: ProjectStatus[] = [
  "active",
  "on_hold",
  "completed",
  "archived",
];

const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  archived: "Archived",
};

const STATUS_DOTS: Record<ProjectStatus, string> = {
  active: "bg-indigo-500",
  on_hold: "bg-amber-500",
  completed: "bg-emerald-500",
  archived: "bg-zinc-500",
};

const EMPTY_MILESTONE_DRAFT: MilestoneDraft = { title: "", due_date: "" };

interface ApiResponse<T> {
  ok?: boolean;
  data?: T;
  error?: { message?: string };
}

interface EditingProject {
  id: string;
  title: string;
  description: string;
  due_date: string;
}

interface EditingMilestone {
  projectId: string;
  id: string;
  title: string;
  due_date: string;
}

interface MilestoneDraft {
  title: string;
  due_date: string;
}

interface ProjectPatch {
  title?: string;
  description?: string;
  status?: ProjectStatus;
  due_date?: string | null;
}

interface MilestonePatch {
  title?: string;
  due_date?: string | null;
  is_completed?: boolean;
}

interface ProjectViewProps {
  project: ProjectRecord;
  editing: EditingProject | null;
  milestoneDrafts: Record<string, MilestoneDraft>;
  editingMilestone: EditingMilestone | null;
  onStatusChange: (projectId: string, status: ProjectStatus) => void;
  onStartEdit: (project: ProjectRecord) => void;
  onEditChange: (field: keyof EditingProject, value: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onArchive: (project: ProjectRecord) => void;
  onDraftChange: (projectId: string, field: keyof MilestoneDraft, value: string) => void;
  onAddMilestone: (projectId: string, e: React.FormEvent) => void;
  onToggleMilestone: (
    projectId: string,
    milestone: MilestoneRecord,
    isCompleted: boolean
  ) => void;
  onRemoveMilestone: (projectId: string, milestone: MilestoneRecord) => void;
  onStartMilestoneEdit: (projectId: string, milestone: MilestoneRecord) => void;
  onMilestoneEditChange: (field: MilestoneEditField, value: string) => void;
  onSaveMilestoneEdit: () => void;
  onCancelMilestoneEdit: () => void;
}

function getProgress(project: ProjectRecord) {
  const total = project.milestones.length;
  const done = project.milestones.filter((m) => m.is_completed).length;
  return { total, done, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
}

function projectsForStatus(projects: ProjectRecord[], status: ProjectStatus) {
  return projects.filter((project) => project.status === status);
}

function ProgressMeter({ pct, compact = false }: { pct: number; compact?: boolean }) {
  return (
    <div className="w-full">
      <div
        className={
          compact
            ? "flex justify-end text-[11px] text-zinc-400"
            : "flex justify-between text-xs text-zinc-400"
        }
      >
        {!compact && <span>Milestone Progress</span>}
        <span>{pct}%</span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
        <div className="h-full bg-violet-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function StatusSelect({
  project,
  onChange,
  className = "",
}: {
  project: ProjectRecord;
  onChange: (status: ProjectStatus) => void;
  className?: string;
}) {
  return (
    <select
      value={project.status}
      onChange={(e) => onChange(e.target.value as ProjectStatus)}
      aria-label={`Status for ${project.title}`}
      className={`rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 ${className}`}
    >
      {STATUSES.map((status) => (
        <option key={status} value={status}>
          {STATUS_LABELS[status]}
        </option>
      ))}
    </select>
  );
}

function ProjectEditFields({
  editing,
  onChange,
  onSave,
  onCancel,
}: {
  editing: EditingProject;
  onChange: (field: keyof EditingProject, value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-2">
      <input
        value={editing.title}
        onChange={(e) => onChange("title", e.target.value)}
        aria-label={`Edit title for ${editing.title || "project"}`}
        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
      />
      <textarea
        value={editing.description}
        onChange={(e) => onChange("description", e.target.value)}
        rows={2}
        aria-label={`Edit description for ${editing.title || "project"}`}
        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
      />
      <input
        type="date"
        value={editing.due_date}
        onChange={(e) => onChange("due_date", e.target.value)}
        aria-label={`Edit due date for ${editing.title || "project"}`}
        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
      />
      <div className="flex items-center gap-2">
        <Button size="sm" type="button" onClick={onSave}>
          <Save className="h-3.5 w-3.5" /> Save
        </Button>
        <Button size="sm" variant="ghost" type="button" onClick={onCancel}>
          <X className="h-3.5 w-3.5" /> Cancel
        </Button>
      </div>
    </div>
  );
}

function MilestoneSection({
  project,
  draft,
  editingMilestone,
  onDraftChange,
  onAdd,
  onToggle,
  onRemove,
  onStartEdit,
  onEditChange,
  onSaveEdit,
  onCancelEdit,
}: {
  project: ProjectRecord;
  draft: MilestoneDraft;
  editingMilestone: EditingMilestone | null;
  onDraftChange: (field: keyof MilestoneDraft, value: string) => void;
  onAdd: (e: React.FormEvent) => void;
  onToggle: (milestone: MilestoneRecord, isCompleted: boolean) => void;
  onRemove: (milestone: MilestoneRecord) => void;
  onStartEdit: (milestone: MilestoneRecord) => void;
  onEditChange: (field: MilestoneEditField, value: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        {project.milestones.map((milestone) => {
          const isEditing =
            editingMilestone?.projectId === project.id &&
            editingMilestone.id === milestone.id;

          if (isEditing && editingMilestone) {
            return (
              <div
                key={milestone.id}
                className="space-y-2 rounded-lg bg-zinc-900/70 px-2.5 py-2 text-xs"
              >
                <input
                  value={editingMilestone.title}
                  onChange={(e) => onEditChange("title", e.target.value)}
                  aria-label={`Edit title for milestone ${milestone.title}`}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={editingMilestone.due_date}
                    onChange={(e) => onEditChange("due_date", e.target.value)}
                    aria-label={`Edit due date for milestone ${milestone.title}`}
                    className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200"
                  />
                  <Button size="sm" type="button" onClick={onSaveEdit}>
                    <Save className="h-3.5 w-3.5" /> Save
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    type="button"
                    onClick={onCancelEdit}
                  >
                    <X className="h-3.5 w-3.5" /> Cancel
                  </Button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={milestone.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-zinc-900/70 px-2.5 py-1.5 text-xs"
            >
              <button
                type="button"
                onClick={() => onToggle(milestone, !milestone.is_completed)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left text-zinc-200"
              >
                {milestone.is_completed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <Circle className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
                )}
                <span
                  className={
                    milestone.is_completed
                      ? "truncate text-zinc-500 line-through"
                      : "truncate"
                  }
                >
                  {milestone.title}
                </span>
              </button>
              <div className="flex shrink-0 items-center gap-2">
                {milestone.due_date && (
                  <span className="whitespace-nowrap text-[11px] text-zinc-500">
                    {milestone.due_date}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onStartEdit(milestone)}
                  className="text-zinc-500 hover:text-indigo-400"
                  aria-label={`Edit milestone ${milestone.title}`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(milestone)}
                  className="text-zinc-500 hover:text-rose-400"
                  aria-label={`Delete milestone ${milestone.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
        {project.milestones.length === 0 && (
          <p className="text-xs text-zinc-500">No milestones yet.</p>
        )}
      </div>

      <form onSubmit={onAdd} className="flex flex-col gap-2">
        <div className="flex min-w-0 gap-2">
          <input
            value={draft.title}
            onChange={(e) => onDraftChange("title", e.target.value)}
            placeholder="Add a milestone..."
            className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
          />
          <Button
            size="sm"
            variant="secondary"
            type="submit"
            aria-label={`Add milestone to ${project.title}`}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
        <input
          type="date"
          value={draft.due_date}
          onChange={(e) => onDraftChange("due_date", e.target.value)}
          aria-label={`Due date for new milestone in ${project.title}`}
          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
        />
      </form>
    </div>
  );
}

function ProjectCard({
  project,
  editing,
  milestoneDrafts,
  editingMilestone,
  onStatusChange,
  onStartEdit,
  onEditChange,
  onSaveEdit,
  onCancelEdit,
  onArchive,
  onDraftChange,
  onAddMilestone,
  onToggleMilestone,
  onRemoveMilestone,
  onStartMilestoneEdit,
  onMilestoneEditChange,
  onSaveMilestoneEdit,
  onCancelMilestoneEdit,
}: ProjectViewProps) {
  const { pct } = getProgress(project);
  const isEditing = editing?.id === project.id;
  const draft = milestoneDrafts[project.id] ?? EMPTY_MILESTONE_DRAFT;

  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <FolderKanban className="h-4 w-4 shrink-0 text-violet-400" />
          {isEditing && editing ? (
            <input
              value={editing.title}
              onChange={(e) => onEditChange("title", e.target.value)}
              aria-label={`Edit title for ${editing.title || "project"}`}
              className="min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
            />
          ) : (
            <h2 className="truncate text-base font-semibold text-zinc-100">
              {project.title}
            </h2>
          )}
        </div>
        <StatusSelect
          project={project}
          onChange={(status) => onStatusChange(project.id, status)}
          className="max-w-[7.5rem]"
        />
      </div>

      {isEditing && editing ? (
        <ProjectEditFields
          editing={editing}
          onChange={onEditChange}
          onSave={onSaveEdit}
          onCancel={onCancelEdit}
        />
      ) : (
        <p className="text-xs text-zinc-400">
          {project.description || "No description yet."}
        </p>
      )}

      <ProgressMeter pct={pct} />

      <MilestoneSection
        project={project}
        draft={draft}
        editingMilestone={editingMilestone}
        onDraftChange={(field, value) => onDraftChange(project.id, field, value)}
        onAdd={(e) => onAddMilestone(project.id, e)}
        onToggle={(milestone, isCompleted) =>
          onToggleMilestone(project.id, milestone, isCompleted)
        }
        onRemove={(milestone) => onRemoveMilestone(project.id, milestone)}
        onStartEdit={(milestone) => onStartMilestoneEdit(project.id, milestone)}
        onEditChange={onMilestoneEditChange}
        onSaveEdit={onSaveMilestoneEdit}
        onCancelEdit={onCancelMilestoneEdit}
      />

      <div className="flex items-center justify-between gap-2 border-t border-zinc-800 pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <Badge>{STATUS_LABELS[project.status]}</Badge>
          {project.due_date && (
            <span className="truncate text-[11px] text-zinc-500">
              Due {project.due_date}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {!isEditing && (
            <Button
              size="sm"
              variant="ghost"
              type="button"
              onClick={() => onStartEdit(project)}
            >
              <Pencil className="h-3.5 w-3.5" /> Edit
            </Button>
          )}
          <Button
            size="sm"
            variant="danger"
            type="button"
            onClick={() => onArchive(project)}
            aria-label={`Archive ${project.title}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </Card>
  );
}

function ProjectRow({
  project,
  editing,
  milestoneDrafts,
  editingMilestone,
  onStatusChange,
  onStartEdit,
  onEditChange,
  onSaveEdit,
  onCancelEdit,
  onArchive,
  onDraftChange,
  onAddMilestone,
  onToggleMilestone,
  onRemoveMilestone,
  onStartMilestoneEdit,
  onMilestoneEditChange,
  onSaveMilestoneEdit,
  onCancelMilestoneEdit,
}: ProjectViewProps) {
  const [showMilestones, setShowMilestones] = useState(false);
  const { pct } = getProgress(project);
  const isEditing = editing?.id === project.id;
  const draft = milestoneDrafts[project.id] ?? EMPTY_MILESTONE_DRAFT;

  return (
    <div className="nv-hover-lift rounded-xl border border-zinc-800/80 bg-zinc-950/60 hover:border-indigo-500/25">
      <div className="grid gap-3 px-3 py-2.5 md:grid-cols-[minmax(0,1.5fr)_8rem_120px_minmax(8rem,1fr)_auto] md:items-center">
        <div className="flex min-w-0 items-center gap-2">
          <FolderKanban className="h-4 w-4 shrink-0 text-violet-400" />
          {isEditing && editing ? (
            <input
              value={editing.title}
              onChange={(e) => onEditChange("title", e.target.value)}
              aria-label={`Edit title for ${editing.title || "project"}`}
              className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
            />
          ) : (
            <span className="truncate text-sm font-medium text-zinc-100">
              {project.title}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Badge>{STATUS_LABELS[project.status]}</Badge>
          <StatusSelect
            project={project}
            onChange={(status) => onStatusChange(project.id, status)}
            className="max-w-[6.5rem]"
          />
        </div>

        <span className="text-xs text-zinc-400">
          {project.due_date ? `Due ${project.due_date}` : "No due date"}
        </span>

        <ProgressMeter pct={pct} compact />

        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            type="button"
            onClick={() => setShowMilestones((current) => !current)}
            aria-expanded={showMilestones}
          >
            {showMilestones ? "Hide" : "Milestones"}
          </Button>
          {!isEditing && (
            <Button
              size="sm"
              variant="ghost"
              type="button"
              onClick={() => onStartEdit(project)}
              aria-label={`Edit ${project.title}`}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            size="sm"
            variant="danger"
            type="button"
            onClick={() => onArchive(project)}
            aria-label={`Archive ${project.title}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {isEditing && editing && (
        <div className="border-t border-zinc-800/80 px-3 py-3">
          <ProjectEditFields
            editing={editing}
            onChange={onEditChange}
            onSave={onSaveEdit}
            onCancel={onCancelEdit}
          />
        </div>
      )}

      {showMilestones && (
        <div className="border-t border-zinc-800/80 px-3 py-3">
          <MilestoneSection
            project={project}
            draft={draft}
            editingMilestone={editingMilestone}
            onDraftChange={(field, value) => onDraftChange(project.id, field, value)}
            onAdd={(e) => onAddMilestone(project.id, e)}
            onToggle={(milestone, isCompleted) =>
              onToggleMilestone(project.id, milestone, isCompleted)
            }
            onRemove={(milestone) => onRemoveMilestone(project.id, milestone)}
            onStartEdit={(milestone) => onStartMilestoneEdit(project.id, milestone)}
            onEditChange={onMilestoneEditChange}
            onSaveEdit={onSaveMilestoneEdit}
            onCancelEdit={onCancelMilestoneEdit}
          />
        </div>
      )}
    </div>
  );
}

export default function ProjectsPage() {
  const [view, setView] = useState<ViewMode>("board");
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const archivedProjectsRef = useRef<ProjectRecord[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [editing, setEditing] = useState<EditingProject | null>(null);
  const [milestoneDrafts, setMilestoneDrafts] = useState<
    Record<string, MilestoneDraft>
  >({});
  const [editingMilestone, setEditingMilestone] =
    useState<EditingMilestone | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const setArchivedCache = useCallback((next: ProjectRecord[]) => {
    archivedProjectsRef.current = next;
  }, []);

  const cacheArchived = useCallback(
    (project: ProjectRecord) => {
      setArchivedCache([
        ...archivedProjectsRef.current.filter((item) => item.id !== project.id),
        { ...project, status: "archived" },
      ]);
    },
    [setArchivedCache]
  );

  const uncacheArchived = useCallback(
    (projectId: string) => {
      setArchivedCache(
        archivedProjectsRef.current.filter((item) => item.id !== projectId)
      );
    },
    [setArchivedCache]
  );

  const updateArchivedProject = useCallback(
    (projectId: string, update: (project: ProjectRecord) => ProjectRecord) => {
      setArchivedCache(
        archivedProjectsRef.current.map((project) =>
          project.id === projectId ? update(project) : project
        )
      );
    },
    [setArchivedCache]
  );

  const loadProjects = useCallback(async () => {
    try {
      const response = await fetch("/api/v1/projects");
      const json = (await response.json()) as ApiResponse<{
        projects: ProjectRecord[];
      }>;
      if (json.ok && json.data?.projects) {
        const fetched = json.data.projects;
        const fetchedIds = new Set(fetched.map((project) => project.id));
        const retained = archivedProjectsRef.current.filter(
          (project) => project.status === "archived" && !fetchedIds.has(project.id)
        );
        setArchivedCache(retained);
        setProjects([...fetched, ...retained]);
        setError("");
      } else {
        setError(json.error?.message ?? "Could not load projects.");
      }
    } catch {
      setError("Could not load projects.");
    } finally {
      setLoading(false);
    }
  }, [setArchivedCache]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError("");
    const response = await fetch("/api/v1/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        description: description.trim(),
        due_date: dueDate || null,
      }),
    });
    const json = (await response.json()) as ApiResponse<{ project: ProjectRecord }>;
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not create the project.");
      return;
    }
    setTitle("");
    setDescription("");
    setDueDate("");
    await loadProjects();
  }

  async function patchProject(id: string, changes: ProjectPatch) {
    const snapshot = projects.find((project) => project.id === id);
    setError("");
    const response = await fetch(`/api/v1/projects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    const json = (await response.json()) as ApiResponse<{ project: ProjectRecord }>;
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not update the project.");
      return false;
    }
    if (snapshot) {
      const next = { ...snapshot, ...changes };
      if (changes.status === "archived") cacheArchived(next);
      else if (changes.status) uncacheArchived(id);
      else updateArchivedProject(id, () => next);
    }
    await loadProjects();
    return true;
  }

  async function archiveProject(project: ProjectRecord) {
    if (!window.confirm(`Archive “${project.title}”?`)) return;
    const response = await fetch(`/api/v1/projects/${project.id}`, {
      method: "DELETE",
    });
    const json = (await response.json()) as ApiResponse<{ archived: boolean }>;
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not archive the project.");
      return;
    }
    cacheArchived({ ...project, status: "archived" });
    await loadProjects();
  }

  function handleStartEdit(project: ProjectRecord) {
    setEditing({
      id: project.id,
      title: project.title,
      description: project.description,
      due_date: project.due_date ?? "",
    });
  }

  function handleEditChange(field: keyof EditingProject, value: string) {
    setEditing((current) => (current ? { ...current, [field]: value } : current));
  }

  async function saveEdit() {
    if (!editing || !editing.title.trim()) return;
    const saved = await patchProject(editing.id, {
      title: editing.title.trim(),
      description: editing.description.trim(),
      due_date: editing.due_date || null,
    });
    if (saved) setEditing(null);
  }

  function handleDraftChange(
    projectId: string,
    field: keyof MilestoneDraft,
    value: string
  ) {
    setMilestoneDrafts((current) => ({
      ...current,
      [projectId]: {
        ...(current[projectId] ?? EMPTY_MILESTONE_DRAFT),
        [field]: value,
      },
    }));
  }

  async function addMilestone(projectId: string, e: React.FormEvent) {
    e.preventDefault();
    const draft = milestoneDrafts[projectId] ?? EMPTY_MILESTONE_DRAFT;
    const value = draft.title.trim();
    if (!value) return;
    setError("");
    const response = await fetch(`/api/v1/projects/${projectId}/milestones`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: value, due_date: draft.due_date || null }),
    });
    const json = (await response.json()) as ApiResponse<{
      milestone: MilestoneRecord;
    }>;
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not add the milestone.");
      return;
    }
    setMilestoneDrafts((current) => ({
      ...current,
      [projectId]: EMPTY_MILESTONE_DRAFT,
    }));
    const created = json.data?.milestone;
    if (created) {
      updateArchivedProject(projectId, (project) => ({
        ...project,
        milestones: [...project.milestones, created],
      }));
    }
    await loadProjects();
  }

  async function patchMilestone(
    projectId: string,
    milestoneId: string,
    changes: MilestonePatch
  ) {
    setError("");
    const response = await fetch(`/api/v1/projects/${projectId}/milestones`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ milestone_id: milestoneId, ...changes }),
    });
    const json = (await response.json()) as ApiResponse<{
      milestone: MilestoneRecord;
    }>;
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not update the milestone.");
      return false;
    }
    const updated = json.data?.milestone;
    if (updated) {
      updateArchivedProject(projectId, (project) => ({
        ...project,
        milestones: project.milestones.map((milestone) =>
          milestone.id === milestoneId ? updated : milestone
        ),
      }));
    }
    await loadProjects();
    return true;
  }

  async function toggleMilestone(
    projectId: string,
    milestone: MilestoneRecord,
    isCompleted: boolean
  ) {
    await patchMilestone(projectId, milestone.id, { is_completed: isCompleted });
  }

  async function removeMilestone(projectId: string, milestone: MilestoneRecord) {
    const response = await fetch(
      `/api/v1/projects/${projectId}/milestones?milestone_id=${encodeURIComponent(milestone.id)}`,
      { method: "DELETE" }
    );
    const json = (await response.json()) as ApiResponse<{ deleted: boolean }>;
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not delete the milestone.");
      return;
    }
    updateArchivedProject(projectId, (project) => ({
      ...project,
      milestones: project.milestones.filter(
        (item) => item.id !== milestone.id
      ),
    }));
    await loadProjects();
  }

  function handleStartMilestoneEdit(
    projectId: string,
    milestone: MilestoneRecord
  ) {
    setEditingMilestone({
      projectId,
      id: milestone.id,
      title: milestone.title,
      due_date: milestone.due_date ?? "",
    });
  }

  function handleMilestoneEditChange(field: MilestoneEditField, value: string) {
    setEditingMilestone((current) =>
      current ? { ...current, [field]: value } : current
    );
  }

  async function saveMilestoneEdit() {
    if (!editingMilestone || !editingMilestone.title.trim()) return;
    const saved = await patchMilestone(
      editingMilestone.projectId,
      editingMilestone.id,
      {
        title: editingMilestone.title.trim(),
        due_date: editingMilestone.due_date || null,
      }
    );
    if (saved) setEditingMilestone(null);
  }

  const viewProps = (project: ProjectRecord): ProjectViewProps => ({
    project,
    editing,
    milestoneDrafts,
    editingMilestone,
    onStatusChange: (projectId, status) => patchProject(projectId, { status }),
    onStartEdit: handleStartEdit,
    onEditChange: handleEditChange,
    onSaveEdit: saveEdit,
    onCancelEdit: () => setEditing(null),
    onArchive: archiveProject,
    onDraftChange: handleDraftChange,
    onAddMilestone: addMilestone,
    onToggleMilestone: toggleMilestone,
    onRemoveMilestone: removeMilestone,
    onStartMilestoneEdit: handleStartMilestoneEdit,
    onMilestoneEditChange: handleMilestoneEditChange,
    onSaveMilestoneEdit: saveMilestoneEdit,
    onCancelMilestoneEdit: () => setEditingMilestone(null),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-zinc-400">
            Track milestones, deadlines, and completion progress across personal and professional projects.
          </p>
        </div>
        <div
          className="inline-flex self-start rounded-lg border border-zinc-800 bg-zinc-950/80 p-1"
          role="group"
          aria-label="Projects view"
        >
          <button
            type="button"
            onClick={() => setView("board")}
            aria-pressed={view === "board"}
            className={
              view === "board"
                ? "inline-flex items-center gap-2 rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 shadow-sm"
                : "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-200"
            }
          >
            <Columns3 className="h-4 w-4" /> Board
          </button>
          <button
            type="button"
            onClick={() => setView("list")}
            aria-pressed={view === "list"}
            className={
              view === "list"
                ? "inline-flex items-center gap-2 rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 shadow-sm"
                : "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-200"
            }
          >
            <List className="h-4 w-4" /> List
          </button>
        </div>
      </div>

      <Card>
        <form onSubmit={createProject} className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Project title..."
              className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-label="Project due date"
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
            />
            <Button type="submit">
              <Plus className="h-4 w-4" /> New Project
            </Button>
          </div>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="What is this project about?"
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
          />
        </form>
      </Card>

      {error && <p className="text-xs text-rose-400">{error}</p>}

      {loading ? (
        <Card className="py-10 text-center text-sm text-zinc-500">
          Loading projects…
        </Card>
      ) : projects.length === 0 && !error ? (
        <Card className="py-10 text-center text-sm text-zinc-500">
          No projects yet. Create one above to start tracking milestones.
        </Card>
      ) : view === "board" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
          {STATUSES.map((status) => {
            const columnProjects = projectsForStatus(projects, status);
            return (
              <section
                key={status}
                aria-label={`${STATUS_LABELS[status]} projects`}
                className="min-w-0 space-y-3 rounded-xl border border-zinc-800/80 bg-zinc-950/40 p-3 transition-colors duration-300 hover:border-indigo-500/25"
              >
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${STATUS_DOTS[status]}`}
                    />
                    <h2 className="text-sm font-semibold text-zinc-200">
                      {STATUS_LABELS[status]}
                    </h2>
                  </div>
                  <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-400">
                    {columnProjects.length}
                  </span>
                </div>
                {columnProjects.length > 0 ? (
                  <div className="nv-stagger-children space-y-3">
                    {columnProjects.map((project) => (
                      <ProjectCard key={project.id} {...viewProps(project)} />
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-zinc-800 px-3 py-6 text-center text-xs text-zinc-500">
                    No {STATUS_LABELS[status].toLowerCase()} projects.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-5">
          {STATUSES.map((status) => {
            const rowProjects = projectsForStatus(projects, status);
            return (
              <section key={status} aria-label={`${STATUS_LABELS[status]} projects`}>
                <div className="mb-2 flex items-center gap-2 px-1">
                  <span className={`h-2 w-2 rounded-full ${STATUS_DOTS[status]}`} />
                  <h2 className="text-sm font-semibold text-zinc-200">
                    {STATUS_LABELS[status]}
                  </h2>
                  <span className="text-[11px] text-zinc-500">
                    {rowProjects.length}
                  </span>
                </div>
                {rowProjects.length > 0 ? (
                  <div className="space-y-2">
                    {rowProjects.map((project) => (
                      <ProjectRow key={project.id} {...viewProps(project)} />
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-zinc-800 px-3 py-4 text-center text-xs text-zinc-500">
                    No {STATUS_LABELS[status].toLowerCase()} projects.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
