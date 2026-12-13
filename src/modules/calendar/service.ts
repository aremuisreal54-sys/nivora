import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  demoEvents,
  demoTasks,
  type EventRecord,
} from "@/lib/demo-data";
import { addDaysToDateKey, dateKeyFromInstant, dayBoundsUtc } from "@/lib/date";
import { detectConflicts, type TimeInterval } from "./conflict-engine";
import {
  projectUnifiedCalendar,
  type CalendarProjection,
} from "./projection";
import { listTasks } from "@/modules/tasks/service";
import { removeRemindersForTarget, scheduleReminder } from "@/modules/notifications/service";
import { getUserPreferences } from "@/modules/preferences/service";
import { triggerAutoGCalSync } from "@/modules/integrations/gcal/service";

const eventFields = {
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000).nullable().optional(),
  space_id: z.string().nullable().optional(),
  task_id: z.string().nullable().optional(),
  category: z.enum([
    "academic",
    "personal",
    "professional",
    "meetings",
    "projects",
    "health_fitness",
    "spiritual",
  ]),
  start_at: z.string().datetime({ offset: true }),
  end_at: z.string().datetime({ offset: true }),
  is_all_day: z.boolean(),
  timezone: z.string().max(64).nullable().optional(),
  location: z.string().max(250).nullable().optional(),
  recurrence_rule: z.string().max(250).nullable().optional(),
  source_type: z.enum(["manual", "time_block", "gcal_external"]),
  is_busy: z.boolean(),
  reminder_minutes_before: z.number().int().min(0).max(10080).nullable().optional(),
};

export const createEventSchema = z.object({
  ...eventFields,
  category: eventFields.category.default("personal"),
  is_all_day: eventFields.is_all_day.default(false),
  source_type: eventFields.source_type.default("manual"),
  is_busy: eventFields.is_busy.default(true),
});

export const updateEventSchema = z.object(eventFields).partial();

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;

function withoutReminderOffset<T extends { reminder_minutes_before?: unknown }>(
  input: T
): Omit<T, "reminder_minutes_before"> {
  const columns = { ...input };
  delete columns.reminder_minutes_before;
  return columns;
}

function firstOf<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function rangeFor(candidate: { start_at: string; end_at: string }) {
  const start = new Date(new Date(candidate.start_at).getTime() - 86400000).toISOString();
  const end = new Date(new Date(candidate.end_at).getTime() + 86400000).toISOString();
  return { start, end };
}

async function syncEventReminder(
  userId: string,
  event: Pick<EventRecord, "id" | "start_at">,
  offsetMinutes?: number | null
): Promise<void> {
  await removeRemindersForTarget(userId, "event", event.id);
  if (offsetMinutes === null) return;
  const preferences = await getUserPreferences(userId);
  const minutes = offsetMinutes ?? preferences.default_reminder_minutes;
  const remindAt = new Date(new Date(event.start_at).getTime() - minutes * 60000);
  if (remindAt.getTime() <= Date.now()) return;

  await scheduleReminder(userId, {
    target_type: "event",
    target_id: event.id,
    offset_minutes: minutes,
    remind_at: remindAt.toISOString(),
    channel: "in_app",
  });
}

export async function listUnifiedCalendar(
  userId: string,
  startIso?: string,
  endIso?: string
): Promise<{
  events: CalendarProjection["items"];
  deadlines: CalendarProjection["items"];
  busyItems: TimeInterval[];
}> {
  const preferences = await getUserPreferences(userId);
  const todayKey = dateKeyFromInstant(new Date().toISOString(), preferences.timezone);
  const fallbackStart = dayBoundsUtc(addDaysToDateKey(todayKey, -7), preferences.timezone).start_at;
  const fallbackEnd = dayBoundsUtc(addDaysToDateKey(todayKey, 30), preferences.timezone).end_at;
  const rangeStart = startIso ?? fallbackStart;
  const rangeEnd = endIso ?? fallbackEnd;

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    // Demo fixtures already include a projected class-session event, so avoid
    // projecting the same timetable rows a second time.
    const projection = projectUnifiedCalendar({
      events: demoEvents,
      tasks: demoTasks,
      rangeStart,
      rangeEnd,
      timeZone: preferences.timezone,
    });
    return splitProjection(projection);
  }

  const [eventsResult, exceptionsResult, sessionsResult, examsResult, tasksResult] =
    await Promise.all([
      supabase
        .from("events")
        .select(
          "id, space_id, task_id, title, description, category, start_at, end_at, is_all_day, timezone, location, recurrence_rule, source_type, is_busy"
        )
        .eq("user_id", userId)
        .gte("end_at", rangeStart)
        .lte("start_at", rangeEnd)
        .order("start_at", { ascending: true }),
      supabase.from("event_exceptions").select("*").eq("user_id", userId),
      supabase
        .from("class_sessions")
        .select(
          "id, course_id, day_of_week, start_time, end_time, venue, session_type, courses(code, title, color_hex, semesters(start_date, end_date))"
        )
        .eq("user_id", userId),
      supabase
        .from("examinations")
        .select("id, course_id, title, exam_date, duration_minutes, venue, courses(code)")
        .eq("user_id", userId)
        .gte("exam_date", rangeStart)
        .lte("exam_date", rangeEnd),
      supabase
        .from("tasks")
        .select("id, title, due_at, priority, status")
        .eq("user_id", userId)
        .not("due_at", "is", null)
        .neq("status", "completed")
        .neq("status", "cancelled")
        .gte("due_at", rangeStart)
        .lte("due_at", rangeEnd),
    ]);

  const firstError =
    eventsResult.error ??
    exceptionsResult.error ??
    sessionsResult.error ??
    examsResult.error ??
    tasksResult.error;
  if (firstError) throw new Error(firstError.message);

  const projection = projectUnifiedCalendar({
    events: (eventsResult.data ?? []) as EventRecord[],
    exceptions: exceptionsResult.data ?? [],
    classSessions: (sessionsResult.data ?? []).map((session) => {
      const course = firstOf(session.courses as never);
      const semester = firstOf(
        (course as { semesters?: unknown } | null)?.semesters as never
      );
      return {
        id: session.id,
        course_id: session.course_id,
        day_of_week: session.day_of_week,
        start_time: session.start_time,
        end_time: session.end_time,
        venue: session.venue,
        session_type: session.session_type,
        course_code: (course as { code?: string } | null)?.code ?? null,
        course_title: (course as { title?: string } | null)?.title ?? null,
        color_hex: (course as { color_hex?: string } | null)?.color_hex ?? null,
        semester_start_date:
          (semester as { start_date?: string } | null)?.start_date ?? null,
        semester_end_date: (semester as { end_date?: string } | null)?.end_date ?? null,
      };
    }),
    exams: (examsResult.data ?? []).map((exam) => ({
      id: exam.id,
      course_id: exam.course_id,
      title: exam.title,
      exam_date: exam.exam_date,
      duration_minutes: exam.duration_minutes,
      venue: exam.venue,
      course_code:
        (firstOf(exam.courses as never) as { code?: string } | null)?.code ?? null,
    })),
    tasks: (tasksResult.data ?? []).map((task) => ({
      id: task.id,
      title: task.title,
      due_at: task.due_at as string,
      priority: task.priority,
      status: task.status,
    })),
    rangeStart,
    rangeEnd,
    timeZone: preferences.timezone,
  });

  return splitProjection(projection);
}

function splitProjection(projection: CalendarProjection) {
  return {
    events: projection.items.filter((item) => item.type !== "deadline"),
    deadlines: projection.items.filter((item) => item.type === "deadline"),
    busyItems: projection.busyItems,
  };
}

export async function checkCalendarConflicts(
  userId: string,
  candidate: { start_at: string; end_at: string; excludeId?: string }
) {
  const range = rangeFor(candidate);
  const calendar = await listUnifiedCalendar(userId, range.start, range.end);
  return detectConflicts(candidate, calendar.busyItems);
}

export async function createEventWithConflictCheck(
  userId: string,
  input: CreateEventInput,
  allowOverlap = false
) {
  if (new Date(input.end_at).getTime() <= new Date(input.start_at).getTime()) {
    throw new Error("end_at must be strictly after start_at.");
  }

  const conflictResult = await checkCalendarConflicts(userId, input);
  if (conflictResult.hasConflict && !allowOverlap) {
    return { created: null, conflictResult };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const newEvent: EventRecord = {
      id: `evt-${Date.now()}`,
      space_id: input.space_id ?? null,
      task_id: input.task_id ?? null,
      title: input.title,
      description: input.description ?? null,
      category: input.category,
      start_at: input.start_at,
      end_at: input.end_at,
      is_all_day: input.is_all_day,
      timezone: input.timezone ?? null,
      location: input.location ?? null,
      recurrence_rule: input.recurrence_rule ?? null,
      source_type: input.source_type,
      is_busy: input.is_busy,
    };
    demoEvents.push(newEvent);
    await syncEventReminder(userId, newEvent, input.reminder_minutes_before);
    triggerAutoGCalSync(userId);
    return { created: newEvent, conflictResult };
  }

  const { data, error } = await supabase
    .from("events")
    .insert({
      user_id: userId,
      ...withoutReminderOffset(input),
      space_id: input.space_id ?? null,
      task_id: input.task_id ?? null,
      description: input.description ?? null,
      timezone: input.timezone ?? null,
      recurrence_rule: input.recurrence_rule ?? null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  await syncEventReminder(userId, data as EventRecord, input.reminder_minutes_before);
  triggerAutoGCalSync(userId);
  return { created: data as EventRecord, conflictResult };
}

export async function updateEvent(
  userId: string,
  eventId: string,
  input: UpdateEventInput,
  allowOverlap = false
) {
  const supabase = await createSupabaseServerClient();

  let existing: EventRecord | null = null;
  if (!supabase) {
    existing = demoEvents.find((item) => item.id === eventId) ?? null;
  } else {
    const { data, error } = await supabase
      .from("events")
      .select("*")
      .eq("id", eventId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    existing = (data as EventRecord | null) ?? null;
  }

  if (!existing) {
    return { updated: null, conflictResult: { hasConflict: false, conflicts: [] } };
  }

  const nextStart = input.start_at ?? existing.start_at;
  const nextEnd = input.end_at ?? existing.end_at;
  const nextIsBusy = input.is_busy ?? existing.is_busy;

  if (new Date(nextEnd).getTime() <= new Date(nextStart).getTime()) {
    throw new Error("end_at must be strictly after start_at.");
  }

  const timingOrBusyChanged =
    "start_at" in input || "end_at" in input || "is_busy" in input;

  const conflictResult =
    timingOrBusyChanged && nextIsBusy
      ? await checkCalendarConflicts(userId, {
          start_at: nextStart,
          end_at: nextEnd,
          excludeId: eventId,
        })
      : { hasConflict: false, conflicts: [] };

  if (conflictResult.hasConflict && !allowOverlap) {
    return { updated: null, conflictResult };
  }

  if (!supabase) {
    Object.assign(existing, withoutReminderOffset(input));
    if ("start_at" in input || "end_at" in input || "reminder_minutes_before" in input) {
      await syncEventReminder(userId, existing, input.reminder_minutes_before);
    }
    triggerAutoGCalSync(userId);
    return { updated: existing, conflictResult };
  }

  const { data, error } = await supabase
    .from("events")
    .update(withoutReminderOffset(input))
    .eq("id", eventId)
    .eq("user_id", userId)
    .select()
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (data && ("start_at" in input || "reminder_minutes_before" in input)) {
    await syncEventReminder(userId, data as EventRecord, input.reminder_minutes_before);
  }
  if (data) triggerAutoGCalSync(userId);
  return { updated: (data as EventRecord | null) ?? null, conflictResult };
}

export async function deleteEvent(userId: string, eventId: string): Promise<boolean> {
  await removeRemindersForTarget(userId, "event", eventId);
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const index = demoEvents.findIndex((item) => item.id === eventId);
    if (index === -1) return false;
    demoEvents.splice(index, 1);
    triggerAutoGCalSync(userId);
    return true;
  }

  const { error, count } = await supabase
    .from("events")
    .delete({ count: "exact" })
    .eq("id", eventId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  if ((count ?? 0) > 0) triggerAutoGCalSync(userId);
  return (count ?? 0) > 0;
}

/** Creates a busy calendar block linked to a canonical task. */
export async function timeBlockTask(
  userId: string,
  taskId: string,
  input: {
    start_at: string;
    end_at: string;
    space_id?: string | null;
    category?: CreateEventInput["category"];
    location?: string | null;
    allow_overlap?: boolean;
  }
) {
  const tasks = await listTasks(userId);
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return null;

  return createEventWithConflictCheck(
    userId,
    {
      title: `Time Block: ${task.title}`,
      description: `Focused work block for ${task.title}`,
      space_id: input.space_id ?? task.space_id,
      task_id: taskId,
      category: input.category ?? "projects",
      start_at: input.start_at,
      end_at: input.end_at,
      is_all_day: false,
      location: input.location ?? null,
      source_type: "time_block",
      is_busy: true,
    },
    Boolean(input.allow_overlap)
  );
}
