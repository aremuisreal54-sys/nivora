import {
  addDaysToDateKey,
  dateKeysBetween,
  weekdayFromDateKey,
  zonedWallTimeToUtc,
} from "@/lib/date";
import type { TimeInterval } from "./conflict-engine";
import { expandRecurrence } from "@/modules/tasks/recurrence";

export type ProjectedSourceType =
  | "manual"
  | "time_block"
  | "gcal_external"
  | "class_session"
  | "exam"
  | "deadline";

export interface CalendarEventLike {
  id: string;
  space_id?: string | null;
  task_id?: string | null;
  title: string;
  description?: string | null;
  category?: string | null;
  start_at: string;
  end_at: string;
  location?: string | null;
  source_type?: string | null;
  is_busy?: boolean | null;
  recurrence_rule?: string | null;
  timezone?: string | null;
}

export interface EventExceptionLike {
  source_type: "event" | "class_session";
  source_id: string;
  original_start_at: string;
  exception_type: "cancelled" | "modified";
  override_start_at?: string | null;
  override_end_at?: string | null;
  override_title?: string | null;
  override_location?: string | null;
}

export interface ClassSessionLike {
  id: string;
  course_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  venue?: string | null;
  session_type?: string | null;
  course_title?: string | null;
  course_code?: string | null;
  color_hex?: string | null;
  semester_start_date?: string | null;
  semester_end_date?: string | null;
}

export interface ExamLike {
  id: string;
  course_id: string;
  title: string;
  exam_date: string;
  duration_minutes: number;
  venue?: string | null;
  course_code?: string | null;
}

export interface TaskDeadlineLike {
  id: string;
  title: string;
  due_at: string | null;
  priority?: string | null;
  status?: string | null;
}

export interface CalendarProjectionInput {
  events: CalendarEventLike[];
  exceptions?: EventExceptionLike[];
  classSessions?: ClassSessionLike[];
  exams?: ExamLike[];
  tasks?: TaskDeadlineLike[];
  rangeStart: string;
  rangeEnd: string;
  timeZone?: string;
}

export interface ProjectedCalendarItem extends TimeInterval {
  source_id: string;
  occurrence_key: string;
  source_type: ProjectedSourceType;
  type: "event" | "class_session" | "exam" | "deadline";
  category: string;
  space_id: string | null;
  task_id: string | null;
  location: string | null;
  description?: string | null;
  priority?: string | null;
}

export interface CalendarProjection {
  items: ProjectedCalendarItem[];
  /** Busy, non-deadline intervals safe to pass into the conflict engine. */
  busyItems: TimeInterval[];
}

function sameInstant(a: string, b: string): boolean {
  return Math.abs(new Date(a).getTime() - new Date(b).getTime()) < 1000;
}

function applyException(
  item: ProjectedCalendarItem,
  sourceType: "event" | "class_session",
  exceptions: EventExceptionLike[]
): ProjectedCalendarItem | null {
  const match = exceptions.find(
    (exception) =>
      exception.source_type === sourceType &&
      exception.source_id === item.source_id &&
      sameInstant(exception.original_start_at, item.start_at)
  );
  if (!match) return item;
  if (match.exception_type === "cancelled") return null;

  const originalStart = new Date(item.start_at).getTime();
  const originalEnd = new Date(item.end_at).getTime();
  const overrideStart = match.override_start_at
    ? new Date(match.override_start_at).getTime()
    : originalStart;
  const shift = overrideStart - originalStart;

  return {
    ...item,
    title: match.override_title ?? item.title,
    location: match.override_location ?? item.location,
    start_at: new Date(overrideStart).toISOString(),
    end_at: new Date(
      match.override_end_at ? new Date(match.override_end_at).getTime() : originalEnd + shift
    ).toISOString(),
  };
}

function projectEvents(
  input: CalendarProjectionInput,
  timeZone: string,
  exceptions: EventExceptionLike[]
): ProjectedCalendarItem[] {
  const items: ProjectedCalendarItem[] = [];
  const rangeStartMs = new Date(input.rangeStart).getTime();
  const rangeEndMs = new Date(input.rangeEnd).getTime();

  for (const event of input.events) {
    const startMs = new Date(event.start_at).getTime();
    const endMs = new Date(event.end_at).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) continue;

    const durationMs = endMs - startMs;
    const starts = event.recurrence_rule
      ? expandRecurrence({
          rule: event.recurrence_rule,
          dtstart: event.start_at,
          rangeStart: input.rangeStart,
          rangeEnd: input.rangeEnd,
          timeZone: event.timezone ?? timeZone,
        })
      : [event.start_at];

    for (const startAt of starts) {
      const item: ProjectedCalendarItem = {
        id: `${event.id}::${startAt}`,
        occurrence_key: startAt,
        source_id: event.id,
        source_type: (event.source_type as ProjectedSourceType) ?? "manual",
        type: "event",
        title: event.title,
        category: event.category ?? "personal",
        space_id: event.space_id ?? null,
        task_id: event.task_id ?? null,
        location: event.location ?? null,
        description: event.description ?? null,
        start_at: startAt,
        end_at: new Date(new Date(startAt).getTime() + durationMs).toISOString(),
        is_busy: event.is_busy !== false,
      };
      const projected = applyException(item, "event", exceptions);
      if (!projected) continue;
      const projectedStart = new Date(projected.start_at).getTime();
      if (projectedStart >= rangeStartMs && projectedStart <= rangeEndMs) {
        items.push(projected);
      }
    }
  }

  return items;
}

function projectClassSessions(
  input: CalendarProjectionInput,
  timeZone: string,
  exceptions: EventExceptionLike[]
): ProjectedCalendarItem[] {
  const items: ProjectedCalendarItem[] = [];

  for (const session of input.classSessions ?? []) {
    for (const dateKey of dateKeysBetween(input.rangeStart, input.rangeEnd, timeZone)) {
      if (weekdayFromDateKey(dateKey) !== session.day_of_week) continue;

      if (
        session.semester_start_date &&
        dateKey < session.semester_start_date.slice(0, 10)
      ) {
        continue;
      }
      if (session.semester_end_date && dateKey > session.semester_end_date.slice(0, 10)) {
        continue;
      }

      const startAt = zonedWallTimeToUtc(dateKey, session.start_time, timeZone);
      let endAt = zonedWallTimeToUtc(dateKey, session.end_time, timeZone);
      if (new Date(endAt).getTime() <= new Date(startAt).getTime()) {
        endAt = zonedWallTimeToUtc(
          addDaysToDateKey(dateKey, 1),
          session.end_time,
          timeZone
        );
      }

      const label = session.course_code
        ? `${session.course_code} — ${session.session_type ?? "class"}`
        : session.course_title ?? "Class session";
      const item: ProjectedCalendarItem = {
        id: `${session.id}::${dateKey}`,
        occurrence_key: startAt,
        source_id: session.id,
        source_type: "class_session",
        type: "class_session",
        title: label,
        category: "academic",
        space_id: null,
        task_id: null,
        location: session.venue ?? null,
        start_at: startAt,
        end_at: endAt,
        is_busy: true,
      };
      const projected = applyException(item, "class_session", exceptions);
      if (projected) items.push(projected);
    }
  }

  return items;
}

function projectExams(input: CalendarProjectionInput): ProjectedCalendarItem[] {
  return (input.exams ?? [])
    .filter((exam) => {
      const ms = new Date(exam.exam_date).getTime();
      return ms >= new Date(input.rangeStart).getTime() && ms <= new Date(input.rangeEnd).getTime();
    })
    .map((exam) => ({
      id: `exam::${exam.id}`,
      occurrence_key: exam.exam_date,
      source_id: exam.id,
      source_type: "exam" as const,
      type: "exam" as const,
      title: exam.course_code ? `${exam.course_code} — ${exam.title}` : exam.title,
      category: "academic",
      space_id: null,
      task_id: null,
      location: exam.venue ?? null,
      start_at: exam.exam_date,
      end_at: new Date(
        new Date(exam.exam_date).getTime() + exam.duration_minutes * 60000
      ).toISOString(),
      is_busy: true,
    }));
}

function projectDeadlines(input: CalendarProjectionInput): ProjectedCalendarItem[] {
  return (input.tasks ?? [])
    .filter((task): task is TaskDeadlineLike & { due_at: string } => {
      if (!task.due_at) return false;
      const ms = new Date(task.due_at).getTime();
      return (
        !Number.isNaN(ms) &&
        ms >= new Date(input.rangeStart).getTime() &&
        ms <= new Date(input.rangeEnd).getTime() &&
        task.status !== "completed" &&
        task.status !== "cancelled"
      );
    })
    .map((task) => ({
      id: `deadline-${task.id}`,
      occurrence_key: task.due_at,
      source_id: task.id,
      source_type: "deadline" as const,
      type: "deadline" as const,
      title: `Due: ${task.title}`,
      category: "personal",
      space_id: null,
      task_id: task.id,
      location: null,
      priority: task.priority ?? null,
      start_at: task.due_at,
      end_at: task.due_at,
      is_busy: false,
    }));
}

/**
 * Builds the canonical unified calendar projection for a date range.
 * Never returns duplicate copies of the same commitment: assignments and
 * time-blocked tasks appear through their canonical events/tasks only.
 */
export function projectUnifiedCalendar(input: CalendarProjectionInput): CalendarProjection {
  const timeZone = input.timeZone ?? "UTC";
  const exceptions = input.exceptions ?? [];

  const items = [
    ...projectEvents(input, timeZone, exceptions),
    ...projectClassSessions(input, timeZone, exceptions),
    ...projectExams(input),
    ...projectDeadlines(input),
  ].sort((a, b) => a.start_at.localeCompare(b.start_at));

  const busyItems: TimeInterval[] = items
    .filter(
      (item) =>
        item.is_busy &&
        new Date(item.end_at).getTime() > new Date(item.start_at).getTime()
    )
    .map((item) => ({
      id: item.id,
      source_id: item.source_id,
      title: item.title,
      start_at: item.start_at,
      end_at: item.end_at,
      is_busy: true,
    }));

  return { items, busyItems };
}
