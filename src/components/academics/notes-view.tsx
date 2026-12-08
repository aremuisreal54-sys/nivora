"use client";

import React, { useEffect, useState } from "react";
import { FileText, GraduationCap, Pencil, Plus, Save, Search, Trash2, X } from "lucide-react";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StudyLibrary } from "@/components/study/study-library";
import { AttachmentList } from "@/components/attachments/attachment-list";
import {
  describeNoteLink,
  EMPTY_LINK_OPTIONS,
  NoteLinkPicker,
  type NoteLinkOptions,
} from "@/components/notes/note-link-picker";
import type { NoteLinkRecord, NoteRecord } from "@/lib/demo-data";

const NOTE_TYPES: NoteRecord["note_type"][] = [
  "quick",
  "lecture",
  "meeting",
  "idea",
  "project",
];

interface EditingNote {
  id: string;
  title: string;
  content_markdown: string;
  note_type: NoteRecord["note_type"];
  links: NoteLinkRecord[];
}

export default function NotesPage() {
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [noteType, setNoteType] = useState<NoteRecord["note_type"]>("quick");
  const [links, setLinks] = useState<NoteLinkRecord[]>([]);
  const [linkOptions, setLinkOptions] = useState<NoteLinkOptions>(EMPTY_LINK_OPTIONS);
  const [editing, setEditing] = useState<EditingNote | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"notes" | "study">("notes");

  async function loadNotes(q = "") {
    const res = await fetch(`/api/v1/notes${q ? `?q=${encodeURIComponent(q)}` : ""}`);
    const json = await res.json().catch(() => null);
    if (json?.ok) {
      setNotes(json.data.notes);
      setError("");
    } else {
      setError(json?.error?.message ?? "Could not load notes.");
    }
    setLoading(false);
  }

  async function loadLinkOptions() {
    const [courseRes, projectRes, taskRes, eventRes] = await Promise.all([
      fetch("/api/v1/academics/courses"),
      fetch("/api/v1/projects"),
      fetch("/api/v1/tasks"),
      fetch("/api/v1/calendar/unified"),
    ]);
    const [courseJson, projectJson, taskJson, eventJson] = await Promise.all([
      courseRes.json(),
      projectRes.json(),
      taskRes.json(),
      eventRes.json(),
    ]);
    setLinkOptions({
      course: courseJson.ok
        ? courseJson.data.courses.map(
            (course: { id: string; code: string; title: string }) => ({
              value: course.id,
              label: `${course.code} — ${course.title}`,
            })
          )
        : [],
      project: projectJson.ok
        ? projectJson.data.projects.map(
            (project: { id: string; title: string }) => ({
              value: project.id,
              label: project.title,
            })
          )
        : [],
      task: taskJson.ok
        ? taskJson.data.tasks.map((task: { id: string; title: string }) => ({
            value: task.id,
            label: task.title,
          }))
        : [],
      event: eventJson.ok
        ? (eventJson.data.events ?? []).map(
            (event: { id: string; title: string }) => ({
              value: event.id,
              label: event.title,
            })
          )
        : [],
    });
  }

  useEffect(() => {
    loadNotes();
    loadLinkOptions();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError("");
    const response = await fetch("/api/v1/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        content_markdown: content,
        note_type: noteType,
        links,
      }),
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not save the note.");
      return;
    }
    setTitle("");
    setContent("");
    setNoteType("quick");
    setLinks([]);
    await loadNotes(query);
  }

  async function saveEdit() {
    if (!editing || !editing.title.trim()) return;
    setError("");
    const response = await fetch(`/api/v1/notes/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: editing.title.trim(),
        content_markdown: editing.content_markdown,
        note_type: editing.note_type,
        links: editing.links,
      }),
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not update the note.");
      return;
    }
    setEditing(null);
    await loadNotes(query);
  }

  async function removeNote(note: NoteRecord) {
    if (!window.confirm(`Delete “${note.title}”?`)) return;
    setError("");
    const response = await fetch(`/api/v1/notes/${note.id}`, {
      method: "DELETE",
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not delete the note.");
      return;
    }
    await loadNotes(query);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Notes & Knowledge</h1>
        <p className="text-sm text-zinc-400">
          Quick notes, lecture summaries, and AI study material grounded in your PDFs.
        </p>
      </div>

      <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950/60 p-1 text-sm">
        <button
          type="button"
          onClick={() => setTab("notes")}
          className={`nv-press flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-all duration-200 ${
            tab === "notes"
              ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-950/40"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <FileText className="h-4 w-4" /> Notes
        </button>
        <button
          type="button"
          onClick={() => setTab("study")}
          className={`nv-press flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-all duration-200 ${
            tab === "study"
              ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-950/40"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <GraduationCap className="h-4 w-4" /> Study Library
        </button>
      </div>

      {tab === "study" ? (
        <StudyLibrary />
      ) : (
        <div className="space-y-6">
          <div className="flex justify-end">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  loadNotes(e.target.value);
                }}
                placeholder="Search notes..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <Card>
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Quick note title..."
              className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
            <select
              value={noteType}
              onChange={(e) => setNoteType(e.target.value as NoteRecord["note_type"])}
              aria-label="Note type"
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-200"
            >
              {NOTE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write markdown notes..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
          />
          <NoteLinkPicker
            links={links}
            options={linkOptions}
            onChange={setLinks}
          />
          <Button type="submit" size="sm">
            <Plus className="h-3.5 w-3.5" /> Save Note
          </Button>
        </form>
      </Card>

      {error && <p className="text-xs text-rose-400">{error}</p>}

      {loading ? (
        <Card className="py-10 text-center text-sm text-zinc-500">Loading notes…</Card>
      ) : notes.length === 0 && !error ? (
        <Card className="py-10 text-center">
          <p className="text-sm font-medium text-zinc-300">
            {query.trim() ? "No notes match your search." : "No notes yet."}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {query.trim()
              ? "Try a different word, or clear the search to see everything."
              : "Use the composer above to save your first note — or press ⌘K from anywhere."}
          </p>
        </Card>
      ) : (
        <div className="nv-stagger-children grid grid-cols-1 gap-4 md:grid-cols-2">
          {notes.map((n) => {
            const isEditing = editing?.id === n.id;
            return (
              <Card key={n.id} className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  {isEditing ? (
                    <input
                      value={editing.title}
                      onChange={(e) =>
                        setEditing((current) =>
                          current ? { ...current, title: e.target.value } : current
                        )
                      }
                      className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
                    />
                  ) : (
                    <h2 className="text-sm font-semibold text-zinc-100">{n.title}</h2>
                  )}
                  <div className="flex items-center gap-1.5">
                    {(n.links ?? []).map((link) => (
                      <Badge
                        key={`${link.target_type}:${link.target_id}`}
                        className="border-indigo-500/30 text-indigo-300"
                      >
                        {describeNoteLink(link, linkOptions)}
                      </Badge>
                    ))}
                    {n.linked_label && (n.links ?? []).length === 0 && (
                      <Badge className="border-indigo-500/30 text-indigo-300">
                        {n.linked_label}
                      </Badge>
                    )}
                    {isEditing ? (
                      <select
                        value={editing.note_type}
                        onChange={(e) =>
                          setEditing((current) =>
                            current
                              ? {
                                  ...current,
                                  note_type: e.target.value as NoteRecord["note_type"],
                                }
                              : current
                          )
                        }
                        className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-200"
                      >
                        {NOTE_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Badge>{n.note_type}</Badge>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <>
                    <textarea
                      rows={5}
                      value={editing.content_markdown}
                      onChange={(e) =>
                        setEditing((current) =>
                          current
                            ? { ...current, content_markdown: e.target.value }
                            : current
                        )
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
                    />
                    <NoteLinkPicker
                      links={editing.links}
                      options={linkOptions}
                      onChange={(nextLinks) =>
                        setEditing((current) =>
                          current ? { ...current, links: nextLinks } : current
                        )
                      }
                    />
                    <div className="flex items-center gap-2">
                      <Button size="sm" type="button" onClick={saveEdit}>
                        <Save className="h-3.5 w-3.5" /> Save
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        type="button"
                        onClick={() => setEditing(null)}
                      >
                        <X className="h-3.5 w-3.5" /> Cancel
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-zinc-400">
                      {n.content_markdown || "No content yet."}
                    </p>
                    <AttachmentList targetType="note" targetId={n.id} />
                    <div className="flex items-center justify-between border-t border-zinc-800 pt-2">
                      <span className="text-[11px] text-zinc-500">
                        Updated {new Date(n.updated_at).toLocaleDateString()}
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          type="button"
                          onClick={() =>
                            setEditing({
                              id: n.id,
                              title: n.title,
                              content_markdown: n.content_markdown,
                              note_type: n.note_type,
                              links: n.links ?? [],
                            })
                          }
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          type="button"
                          onClick={() => removeNote(n)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </Card>
            );
          })}
        </div>
      )}
        </div>
      )}
    </div>
  );
}
