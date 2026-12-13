"use client";

import React, { useEffect, useState } from "react";
import { BookOpen, CalendarRange, Check, FileCheck2, Pencil, Plus, Star, Trash2, X } from "lucide-react";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type {
  AcademicSessionRecord,
  CourseRecord,
  SemesterRecord,
} from "@/lib/demo-data";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SESSION_TYPES: CourseRecord["timetable"][number]["session_type"][] = [
  "lecture",
  "lab",
  "tutorial",
];

type Tab = "timetable" | "assignments" | "exams";
type ModalKind = Tab;

interface CourseDraft {
  code: string;
  title: string;
  lecturer_name: string;
  color_hex: string;
  semester_id: string;
}

interface SessionDraft {
  name: string;
}

interface SemesterDraft {
  session_id: string;
  name: string;
  start_date: string;
  end_date: string;
}

interface ItemForm {
  day_of_week: string;
  start_time: string;
  end_time: string;
  venue: string;
  session_type: CollegeSessionType;
  title: string;
  due_at: string;
  weight_percent: string;
  exam_date: string;
  duration_minutes: string;
}

type CollegeSessionType = CourseRecord["timetable"][number]["session_type"];

function toLocalInput(date: Date): string {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function defaultForm(): ItemForm {
  return {
    day_of_week: "1",
    start_time: "09:00",
    end_time: "10:00",
    venue: "",
    session_type: "lecture",
    title: "",
    due_at: toLocalInput(new Date(Date.now() + 7 * 86400000)),
    weight_percent: "10",
    exam_date: toLocalInput(new Date(Date.now() + 14 * 86400000)),
    duration_minutes: "120",
  };
}

/**
 * Date rendering is deferred until mount so server-rendered markup never
 * disagrees with the browser's timezone or clock.
 */
function When({
  value,
  withRelative = false,
}: {
  value: string;
  withRelative?: boolean;
}) {
  const [state, setState] = useState<{ label: string; relative: string } | null>(
    null
  );

  useEffect(() => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      setState({ label: "No date", relative: "" });
      return;
    }
    const days = Math.ceil((date.getTime() - Date.now()) / 86400000);
    const relative =
      days < 0
        ? "past"
        : days === 0
          ? "today"
          : days === 1
            ? "in 1 day"
            : `in ${days} days`;
    setState({ label: date.toLocaleString(), relative });
  }, [value]);

  if (!state) return <span suppressHydrationWarning>…</span>;
  return (
    <span suppressHydrationWarning>
      {state.label}
      {withRelative ? ` · ${state.relative}` : ""}
    </span>
  );
}

export default function AcademicsPage() {
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [sessions, setSessions] = useState<AcademicSessionRecord[]>([]);
  const [semesters, setSemesters] = useState<SemesterRecord[]>([]);
  const [draft, setDraft] = useState<CourseDraft>({
    code: "",
    title: "",
    lecturer_name: "",
    color_hex: "#68BC98",
    semester_id: "",
  });
  const [sessionDraft, setSessionDraft] = useState<SessionDraft>({ name: "" });
  const [semesterDraft, setSemesterDraft] = useState<SemesterDraft>({
    session_id: "",
    name: "",
    start_date: "",
    end_date: "",
  });
  const [tabs, setTabs] = useState<Record<string, Tab>>({});
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [modal, setModal] = useState<{
    courseId: string;
    kind: ModalKind;
    assignmentId?: string;
  } | null>(null);
  const [form, setForm] = useState<ItemForm>(() => defaultForm());
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function loadCourses() {
    try {
      const response = await fetch("/api/v1/academics/courses");
      const json = await response.json().catch(() => null);
      if (json?.ok) {
        setCourses(json.data.courses);
        setError("");
      } else {
        setError(json?.error?.message ?? "Could not load courses.");
      }
    } catch {
      setError("Could not load courses.");
    } finally {
      setLoading(false);
    }
  }

  async function loadTerms() {
    const [sessionRes, semesterRes] = await Promise.all([
      fetch("/api/v1/academics/sessions"),
      fetch("/api/v1/academics/semesters"),
    ]);
    const [sessionJson, semesterJson] = await Promise.all([
      sessionRes.json().catch(() => null),
      semesterRes.json().catch(() => null),
    ]);
    if (!sessionJson?.ok || !semesterJson?.ok) {
      setError(
        sessionJson?.error?.message ??
          semesterJson?.error?.message ??
          "Could not load academic terms."
      );
    }
    const nextSessions: AcademicSessionRecord[] = sessionJson?.ok
      ? sessionJson.data.sessions
      : [];
    const nextSemesters: SemesterRecord[] = semesterJson?.ok
      ? semesterJson.data.semesters
      : [];
    setSessions(nextSessions);
    setSemesters(nextSemesters);
    setSemesterDraft((current) => ({
      ...current,
      session_id:
        current.session_id ||
        nextSessions.find((session) => session.is_current)?.id ||
        nextSessions[0]?.id ||
        "",
    }));
  }

  useEffect(() => {
    loadCourses();
    loadTerms();
  }, []);

  async function createSession(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionDraft.name.trim()) return;
    setError("");
    const response = await fetch("/api/v1/academics/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: sessionDraft.name.trim(), is_current: sessions.length === 0 }),
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not create the academic session.");
      return;
    }
    setSessionDraft({ name: "" });
    await loadTerms();
  }

  async function createSemester(e: React.FormEvent) {
    e.preventDefault();
    if (!semesterDraft.session_id || !semesterDraft.name.trim()) return;
    if (!semesterDraft.start_date || !semesterDraft.end_date) {
      setError("Semester start and end dates are required.");
      return;
    }
    setError("");
    const response = await fetch("/api/v1/academics/semesters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: semesterDraft.session_id,
        name: semesterDraft.name.trim(),
        start_date: semesterDraft.start_date,
        end_date: semesterDraft.end_date,
        is_current: semesters.length === 0,
      }),
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not create the semester.");
      return;
    }
    setSemesterDraft((current) => ({
      ...current,
      name: "",
      start_date: "",
      end_date: "",
    }));
    await loadTerms();
  }

  async function markCurrentSession(session: AcademicSessionRecord) {
    await fetch(`/api/v1/academics/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_current: true }),
    });
    await loadTerms();
  }

  async function markCurrentSemester(semester: SemesterRecord) {
    await fetch(`/api/v1/academics/semesters/${semester.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_current: true }),
    });
    await loadTerms();
  }

  async function createCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.code.trim() || !draft.title.trim()) return;
    setError("");
    const response = await fetch("/api/v1/academics/courses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: draft.code.trim(),
        title: draft.title.trim(),
        lecturer_name: draft.lecturer_name.trim() || "TBA",
        color_hex: draft.color_hex,
        semester_id: draft.semester_id || undefined,
      }),
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not create the course.");
      return;
    }
    setDraft({
      code: "",
      title: "",
      lecturer_name: "",
      color_hex: "#68BC98",
      semester_id: draft.semester_id,
    });
    setShowCourseForm(false);
    await loadCourses();
  }

  async function removeCourse(course: CourseRecord) {
    if (!window.confirm(`Delete ${course.code} and all its timetable items?`)) return;
    const response = await fetch(`/api/v1/academics/courses/${course.id}`, {
      method: "DELETE",
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not delete the course.");
      return;
    }
    await loadCourses();
  }

  function openModal(courseId: string, kind: ModalKind) {
    setModal({ courseId, kind });
    setForm(defaultForm());
    setError("");
  }

  function openAssignmentEdit(
    courseId: string,
    assignment: CourseRecord["assignments"][number]
  ) {
    setModal({ courseId, kind: "assignments", assignmentId: assignment.id });
    setForm({
      ...defaultForm(),
      title: assignment.title,
      due_at: toLocalInput(new Date(assignment.due_at)),
      weight_percent: String(assignment.weight_percent),
    });
    setError("");
  }

  async function submitItem(e: React.FormEvent) {
    e.preventDefault();
    if (!modal) return;
    setError("");
    const base = `/api/v1/academics/courses/${modal.courseId}`;

    try {
      if (modal.kind === "timetable") {
        if (form.start_time >= form.end_time) {
          throw new Error("End time must be after the start time.");
        }
        const response = await fetch(`${base}/timetable`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            day_of_week: Number(form.day_of_week),
            start_time: form.start_time,
            end_time: form.end_time,
            venue: form.venue.trim() || null,
            session_type: form.session_type,
          }),
        });
        const json = await response.json();
        if (!response.ok || !json.ok) {
          throw new Error(json.error?.message ?? "Could not add the class.");
        }
      } else if (modal.kind === "assignments") {
        if (!form.title.trim()) throw new Error("Assignment title is required.");
        const response = await fetch(
          modal.assignmentId
            ? `${base}/assignments/${modal.assignmentId}`
            : `${base}/assignments`,
          {
            method: modal.assignmentId ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: form.title.trim(),
              due_at: new Date(form.due_at).toISOString(),
              weight_percent: Number(form.weight_percent) || 0,
              priority: "high",
            }),
          }
        );
        const json = await response.json();
        if (!response.ok || !json.ok) {
          throw new Error(
            json.error?.message ?? "Could not save the assignment."
          );
        }
      } else {
        if (!form.title.trim()) throw new Error("Exam title is required.");
        const response = await fetch(`${base}/exams`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: form.title.trim(),
            exam_date: new Date(form.exam_date).toISOString(),
            duration_minutes: Number(form.duration_minutes) || 120,
            venue: form.venue.trim() || null,
          }),
        });
        const json = await response.json();
        if (!response.ok || !json.ok) {
          throw new Error(json.error?.message ?? "Could not add the exam.");
        }
      }

      setModal(null);
      await loadCourses();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the item.");
    }
  }

  async function removeSession(courseId: string, sessionId: string) {
    await fetch(
      `/api/v1/academics/courses/${courseId}/timetable?session_id=${encodeURIComponent(sessionId)}`,
      { method: "DELETE" }
    );
    await loadCourses();
  }

  async function removeExam(courseId: string, examId: string) {
    await fetch(
      `/api/v1/academics/courses/${courseId}/exams?exam_id=${encodeURIComponent(examId)}`,
      { method: "DELETE" }
    );
    await loadCourses();
  }

  async function toggleAssignment(
    courseId: string,
    assignment: CourseRecord["assignments"][number]
  ) {
    setError("");
    const response = await fetch(
      `/api/v1/academics/courses/${courseId}/assignments/${assignment.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: assignment.status === "completed" ? "upcoming" : "completed",
        }),
      }
    );
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not update the assignment.");
      return;
    }
    await loadCourses();
  }

  async function removeAssignment(
    courseId: string,
    assignment: CourseRecord["assignments"][number]
  ) {
    if (
      !window.confirm(
        `Delete “${assignment.title}”? Its linked task will be removed too.`
      )
    ) {
      return;
    }
    setError("");
    const response = await fetch(
      `/api/v1/academics/courses/${courseId}/assignments/${assignment.id}`,
      { method: "DELETE" }
    );
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not delete the assignment.");
      return;
    }
    await loadCourses();
  }

  const activeTab = (courseId: string): Tab => tabs[courseId] ?? "timetable";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Academic Workspace</h1>
          <p className="text-sm text-zinc-400">
            Manage courses, weekly class timetables, assignments, and exams linked directly to Tasks.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => setShowCourseForm((open) => !open)}
          aria-expanded={showCourseForm}
        >
          <Plus className="h-4 w-4" />
          {showCourseForm ? "Hide course form" : "Add course"}
        </Button>
      </div>

      <Card className="space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
          <CalendarRange className="h-3.5 w-3.5 text-indigo-400" />
          Academic terms
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {sessions.map((session) => (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => markCurrentSession(session)}
                  className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition ${
                    session.is_current
                      ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-300"
                      : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                  }`}
                  title={session.is_current ? "Current session" : "Set as current session"}
                >
                  {session.is_current && <Star className="h-3 w-3" />}
                  {session.name}
                </button>
              ))}
              {sessions.length === 0 && (
                <span className="text-xs text-zinc-500">No academic sessions yet.</span>
              )}
            </div>
            <form onSubmit={createSession} className="flex items-center gap-2">
              <input
                value={sessionDraft.name}
                onChange={(e) => setSessionDraft({ name: e.target.value })}
                placeholder="e.g. 2026/2027"
                className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
              <Button type="submit" size="sm" variant="secondary">
                <Plus className="h-3.5 w-3.5" /> Session
              </Button>
            </form>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {semesters.map((semester) => (
                <button
                  key={semester.id}
                  type="button"
                  onClick={() => markCurrentSemester(semester)}
                  className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition ${
                    semester.is_current
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                      : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                  }`}
                  title={
                    semester.is_current
                      ? "Current semester"
                      : `Set as current (${semester.start_date} → ${semester.end_date})`
                  }
                >
                  {semester.is_current && <Star className="h-3 w-3" />}
                  {semester.name}
                </button>
              ))}
              {semesters.length === 0 && (
                <span className="text-xs text-zinc-500">No semesters yet.</span>
              )}
            </div>
            <form onSubmit={createSemester} className="grid gap-2 sm:grid-cols-2">
              <select
                value={semesterDraft.session_id}
                onChange={(e) =>
                  setSemesterDraft((d) => ({ ...d, session_id: e.target.value }))
                }
                aria-label="Academic session"
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="">Session…</option>
                {sessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    {session.name}
                  </option>
                ))}
              </select>
              <input
                value={semesterDraft.name}
                onChange={(e) => setSemesterDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder="Semester name"
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="date"
                value={semesterDraft.start_date}
                onChange={(e) =>
                  setSemesterDraft((d) => ({ ...d, start_date: e.target.value }))
                }
                aria-label="Semester start date"
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
              />
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={semesterDraft.end_date}
                  onChange={(e) =>
                    setSemesterDraft((d) => ({ ...d, end_date: e.target.value }))
                  }
                  aria-label="Semester end date"
                  className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
                />
                <Button type="submit" size="sm" variant="secondary">
                  <Plus className="h-3.5 w-3.5" /> Semester
                </Button>
              </div>
            </form>
          </div>
        </div>
      </Card>

      {showCourseForm && (
      <Card className="nv-pop">
        <form onSubmit={createCourse} className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-[8rem_1fr_12rem_auto]">
            <input
              value={draft.code}
              onChange={(e) => setDraft((d) => ({ ...d, code: e.target.value }))}
              placeholder="Code"
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
            <input
              value={draft.title}
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
              placeholder="Course title"
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
            <input
              value={draft.lecturer_name}
              onChange={(e) =>
                setDraft((d) => ({ ...d, lecturer_name: e.target.value }))
              }
              placeholder="Lecturer (optional)"
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={draft.color_hex}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, color_hex: e.target.value }))
                }
                aria-label="Course colour"
                className="h-9 w-10 rounded border border-zinc-800 bg-zinc-900"
              />
              <Button type="submit">
                <Plus className="h-4 w-4" /> Add Course
              </Button>
            </div>
          </div>
          {semesters.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-zinc-400">
              Semester
              <select
                value={draft.semester_id}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, semester_id: e.target.value }))
                }
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="">Current / default</option>
                {semesters.map((semester) => (
                  <option key={semester.id} value={semester.id}>
                    {semester.name}
                    {semester.is_current ? " (current)" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
        </form>
      </Card>
      )}

      {error && !modal && <p className="text-xs text-rose-400">{error}</p>}

      {loading ? (
        <Card className="py-10 text-center text-sm text-zinc-500">
          Loading courses…
        </Card>
      ) : courses.length === 0 && !error ? (
        <Card className="py-10 text-center text-sm text-zinc-500">
          No courses yet. Add your first course above.
        </Card>
      ) : (
        <div className="nv-stagger-children grid grid-cols-1 gap-5 md:grid-cols-2">
          {courses.map((course) => {
            const tab = activeTab(course.id);
            return (
              <Card key={course.id} className="space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: course.color_hex }}
                      />
                      <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        {course.code}
                      </span>
                    </div>
                    <h2 className="mt-1 text-base font-semibold text-zinc-100">
                      {course.title}
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Lecturer: {course.lecturer_name}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <BookOpen className="h-4 w-4 text-zinc-500" />
                    <button
                      onClick={() => removeCourse(course)}
                      className="rounded p-1 text-zinc-500 hover:text-rose-400"
                      aria-label={`Delete ${course.code}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
                  {(
                    [
                      { id: "timetable" as const, label: "Timetable" },
                      { id: "assignments" as const, label: "Assignments" },
                      { id: "exams" as const, label: "Exams" },
                    ]
                  ).map((option) => (
                    <button
                      key={option.id}
                      onClick={() =>
                        setTabs((current) => ({ ...current, [course.id]: option.id }))
                      }
                      className={`flex-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                        tab === option.id
                          ? "bg-indigo-600 text-white"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                {tab === "timetable" && (
                  <div className="space-y-1.5">
                    {course.timetable.map((tt) => (
                      <div
                        key={tt.id}
                        className="flex items-center justify-between rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs"
                      >
                        <span className="text-zinc-200">
                          {DAYS[tt.day_of_week]} · {tt.start_time}–{tt.end_time}
                        </span>
                        <div className="flex items-center gap-2 text-zinc-400">
                          <span>
                            {tt.venue} ({tt.session_type})
                          </span>
                          <button
                            onClick={() => removeSession(course.id, tt.id)}
                            className="text-zinc-500 hover:text-rose-400"
                            aria-label="Delete class session"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {course.timetable.length === 0 && (
                      <p className="text-xs text-zinc-500">No weekly classes yet.</p>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      type="button"
                      onClick={() => openModal(course.id, "timetable")}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add class
                    </Button>
                  </div>
                )}

                {tab === "assignments" && (
                  <div className="space-y-1.5">
                    {course.assignments.map((a) => {
                      const done = a.status === "completed";
                      return (
                        <div
                          key={a.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                            done
                              ? "border-emerald-500/20 bg-emerald-500/5"
                              : "border-zinc-800/80 bg-zinc-950"
                          }`}
                        >
                          <div className="min-w-0">
                            <div
                              className={
                                done
                                  ? "text-zinc-500 line-through"
                                  : "text-zinc-200"
                              }
                            >
                              {a.title}
                            </div>
                            <div className="text-xs text-zinc-500">
                              Due <When value={a.due_at} withRelative />
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <Badge>{a.weight_percent}%</Badge>
                            <button
                              type="button"
                              onClick={() => toggleAssignment(course.id, a)}
                              className={
                                done
                                  ? "rounded p-1 text-emerald-400 hover:bg-emerald-500/10"
                                  : "rounded p-1 text-zinc-500 hover:bg-emerald-500/10 hover:text-emerald-400"
                              }
                              aria-label={
                                done
                                  ? `Mark ${a.title} as not completed`
                                  : `Mark ${a.title} as completed`
                              }
                              title={done ? "Reopen assignment" : "Mark complete"}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openAssignmentEdit(course.id, a)}
                              className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                              aria-label={`Edit ${a.title}`}
                              title="Edit assignment"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeAssignment(course.id, a)}
                              className="rounded p-1 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400"
                              aria-label={`Delete ${a.title}`}
                              title="Delete assignment"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {course.assignments.length === 0 && (
                      <p className="text-xs text-zinc-500">No assignments yet.</p>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      type="button"
                      onClick={() => openModal(course.id, "assignments")}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add assignment
                    </Button>
                  </div>
                )}

                {tab === "exams" && (
                  <div className="space-y-1.5">
                    {(course.exams ?? []).map((exam) => (
                      <div
                        key={exam.id}
                        className="flex items-center justify-between rounded-lg border border-rose-500/20 bg-rose-500/5 px-2.5 py-1.5 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-zinc-200">
                            <FileCheck2 className="h-3 w-3 text-rose-400" />
                            {exam.title}
                          </div>
                          <div className="text-xs text-zinc-500">
                            <When value={exam.exam_date} withRelative /> ·{" "}
                            {exam.duration_minutes} min
                            {exam.venue ? ` · ${exam.venue}` : ""}
                          </div>
                        </div>
                        <button
                          onClick={() => removeExam(course.id, exam.id)}
                          className="text-zinc-500 hover:text-rose-400"
                          aria-label="Delete exam"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    {(course.exams ?? []).length === 0 && (
                      <p className="text-xs text-zinc-500">No exams scheduled.</p>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      type="button"
                      onClick={() => openModal(course.id, "exams")}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add exam
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {modal && (
        <div className="nv-modal-backdrop fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 pt-16">
          <div className="nv-modal-panel w-full max-w-lg rounded-2xl p-5">
            <div aria-hidden className="nv-modal-aura" />
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h2 className="text-sm font-semibold text-zinc-100">
                {modal.kind === "timetable"
                  ? "Add class session"
                  : modal.kind === "assignments"
                    ? modal.assignmentId
                      ? "Edit assignment"
                      : "Add assignment"
                    : "Add exam"}
              </h2>
              <button
                onClick={() => setModal(null)}
                className="rounded-md p-1 text-zinc-400 hover:text-zinc-100"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submitItem} className="mt-4 space-y-3">
              {modal.kind === "timetable" ? (
                <>
                  <label className="block space-y-1 text-xs text-zinc-400">
                    Day
                    <select
                      value={form.day_of_week}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, day_of_week: e.target.value }))
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                    >
                      {DAYS.map((day, index) => (
                        <option key={day} value={index}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1 text-xs text-zinc-400">
                      Starts
                      <input
                        type="time"
                        value={form.start_time}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, start_time: e.target.value }))
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                      />
                    </label>
                    <label className="space-y-1 text-xs text-zinc-400">
                      Ends
                      <input
                        type="time"
                        value={form.end_time}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, end_time: e.target.value }))
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                      />
                    </label>
                    <label className="space-y-1 text-xs text-zinc-400">
                      Venue
                      <input
                        value={form.venue}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, venue: e.target.value }))
                        }
                        placeholder="Optional"
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-500"
                      />
                    </label>
                    <label className="space-y-1 text-xs text-zinc-400">
                      Type
                      <select
                        value={form.session_type}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            session_type: e.target.value as CollegeSessionType,
                          }))
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                      >
                        {SESSION_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </>
              ) : (
                <>
                  <label className="block space-y-1 text-xs text-zinc-400">
                    Title
                    <input
                      value={form.title}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, title: e.target.value }))
                      }
                      placeholder={
                        modal.kind === "assignments"
                          ? "Assignment title"
                          : "Exam title"
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
                    />
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1 text-xs text-zinc-400">
                      {modal.kind === "assignments" ? "Due" : "Exam date"}
                      <input
                        type="datetime-local"
                        value={
                          modal.kind === "assignments" ? form.due_at : form.exam_date
                        }
                        onChange={(e) =>
                          setForm((f) =>
                            modal.kind === "assignments"
                              ? { ...f, due_at: e.target.value }
                              : { ...f, exam_date: e.target.value }
                          )
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                      />
                    </label>
                    {modal.kind === "assignments" ? (
                      <label className="space-y-1 text-xs text-zinc-400">
                        Weight (%)
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={form.weight_percent}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              weight_percent: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                        />
                      </label>
                    ) : (
                      <label className="space-y-1 text-xs text-zinc-400">
                        Duration (minutes)
                        <input
                          type="number"
                          min={15}
                          max={600}
                          value={form.duration_minutes}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              duration_minutes: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                        />
                      </label>
                    )}
                  </div>
                  {modal.kind === "exams" && (
                    <label className="block space-y-1 text-xs text-zinc-400">
                      Venue
                      <input
                        value={form.venue}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, venue: e.target.value }))
                        }
                        placeholder="Optional"
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-500"
                      />
                    </label>
                  )}
                </>
              )}

              {error && <p className="text-xs text-rose-400">{error}</p>}

              <div className="flex items-center justify-end gap-2 border-t border-zinc-800 pt-3">
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => setModal(null)}
                >
                  Cancel
                </Button>
                <Button size="sm" type="submit">
                  {modal.kind === "assignments" && modal.assignmentId ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Save changes
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" /> Add
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
