import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import {
  demoCourses,
  demoEvents,
  demoPushSubscriptions,
  demoReminders,
  demoTasks,
  type ReminderRecord,
} from "@/lib/demo-data";
import { timeFromInstant } from "@/lib/date";
import { log } from "@/lib/logger";
import { getUserPreferences } from "@/modules/preferences/service";
import { deliverReminder } from "./transports";

export const scheduleReminderSchema = z.object({
  target_type: z.enum(["task", "event", "assignment", "exam"]),
  target_id: z.string().min(1),
  offset_minutes: z.number().int().min(0).max(10080).default(15),
  channel: z.enum(["in_app", "web_push", "email"]).default("in_app"),
  /** Optional explicit delivery time; derived from the target when omitted by callers. */
  remind_at: z.string().datetime({ offset: true }).optional(),
});

export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
  user_agent: z.string().max(500).optional(),
});

export type ScheduleReminderInput = z.infer<typeof scheduleReminderSchema>;

function idempotencyKey(input: ScheduleReminderInput): string {
  return `${input.target_type}:${input.target_id}:${input.channel}:${input.offset_minutes}`;
}

export async function scheduleReminder(
  userId: string,
  input: ScheduleReminderInput
): Promise<ReminderRecord> {
  if (!input.remind_at) {
    throw new Error("remind_at is required when scheduling a reminder.");
  }

  const key = idempotencyKey(input);
  const row = {
    user_id: userId,
    target_type: input.target_type,
    target_id: input.target_id,
    remind_at: input.remind_at,
    channel: input.channel,
    status: "pending" as const,
    idempotency_key: key,
  };

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const existing = demoReminders.find((reminder) => reminder.idempotency_key === key);
    if (existing) {
      Object.assign(existing, { remind_at: input.remind_at, status: "pending" });
      return existing;
    }
    const created: ReminderRecord = {
      id: `rem-${Date.now()}`,
      ...row,
      sent_at: null,
      created_at: new Date().toISOString(),
    };
    demoReminders.push(created);
    return created;
  }

  const { data, error } = await supabase
    .from("reminders")
    .upsert(row, { onConflict: "idempotency_key" })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as ReminderRecord;
}

/** Removes stale reminders when a target's due time changes or is cleared. */
export async function removeRemindersForTarget(
  userId: string,
  targetType: ReminderRecord["target_type"],
  targetId: string
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    for (let index = demoReminders.length - 1; index >= 0; index -= 1) {
      const reminder = demoReminders[index];
      if (reminder.target_type === targetType && reminder.target_id === targetId) {
        demoReminders.splice(index, 1);
      }
    }
    return;
  }

  const { error } = await supabase
    .from("reminders")
    .delete()
    .eq("user_id", userId)
    .eq("target_type", targetType)
    .eq("target_id", targetId)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
}

export async function listReminderInbox(userId: string): Promise<ReminderRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return demoReminders
      .filter((reminder) => reminder.user_id === userId)
      .sort((a, b) => a.remind_at.localeCompare(b.remind_at));
  }

  const { data, error } = await supabase
    .from("reminders")
    .select("*")
    .eq("user_id", userId)
    .neq("status", "failed")
    .order("remind_at", { ascending: true })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as ReminderRecord[];
}

export interface ReminderInboxItem extends ReminderRecord {
  title: string;
  link: string;
  target_at: string | null;
}

interface ReminderTarget {
  title: string;
  at: string | null;
}

export function reminderLink(targetType: ReminderRecord["target_type"]): string {
  switch (targetType) {
    case "event":
      return "/calendar";
    case "task":
      return "/tasks";
    case "assignment":
    case "exam":
      return "/academics";
  }
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function setIfPresent<K, V>(map: Map<K, V>, key: K, value: V | undefined) {
  if (value !== undefined) map.set(key, value);
}

/**
 * Reminder inbox rows joined with the title and page of the entity they point
 * at, so the notification centre can render meaningful entries.
 */
export async function listReminderInboxItems(
  userId: string
): Promise<ReminderInboxItem[]> {
  const reminders = await listReminderInbox(userId);
  if (reminders.length === 0) return [];

  const idsFor = (type: ReminderRecord["target_type"]) => [
    ...new Set(
      reminders
        .filter((reminder) => reminder.target_type === type)
        .map((reminder) => reminder.target_id)
    ),
  ];

  const taskIds = idsFor("task");
  const eventIds = idsFor("event");
  const assignmentIds = idsFor("assignment");
  const examIds = idsFor("exam");

  const targets = new Map<string, ReminderTarget>();
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    for (const task of demoTasks) {
      if (taskIds.includes(task.id)) {
        targets.set(`task:${task.id}`, { title: task.title, at: task.due_at });
      }
    }
    for (const event of demoEvents) {
      if (eventIds.includes(event.id)) {
        targets.set(`event:${event.id}`, {
          title: event.title,
          at: event.start_at,
        });
      }
    }
    for (const course of demoCourses) {
      for (const assignment of course.assignments) {
        if (assignmentIds.includes(assignment.id)) {
          const linkedTask = demoTasks.find(
            (task) => task.id === assignment.task_id
          );
          targets.set(`assignment:${assignment.id}`, {
            title: linkedTask?.title ?? assignment.title,
            at: linkedTask?.due_at ?? assignment.due_at,
          });
        }
      }
      for (const exam of course.exams ?? []) {
        if (examIds.includes(exam.id)) {
          targets.set(`exam:${exam.id}`, {
            title: exam.title,
            at: exam.exam_date,
          });
        }
      }
    }
    return reminders.map((reminder) => decorate(reminder, targets));
  }

  if (taskIds.length > 0) {
    const { data, error } = await supabase
      .from("tasks")
      .select("id, title, due_at")
      .eq("user_id", userId)
      .in("id", taskIds);
    if (error) throw new Error(error.message);
    for (const task of data ?? []) {
      setIfPresent(targets, `task:${task.id}`, {
        title: task.title as string,
        at: (task.due_at as string | null) ?? null,
      });
    }
  }

  if (eventIds.length > 0) {
    const { data, error } = await supabase
      .from("events")
      .select("id, title, start_at")
      .eq("user_id", userId)
      .in("id", eventIds);
    if (error) throw new Error(error.message);
    for (const event of data ?? []) {
      setIfPresent(targets, `event:${event.id}`, {
        title: event.title as string,
        at: (event.start_at as string | null) ?? null,
      });
    }
  }

  if (examIds.length > 0) {
    const { data, error } = await supabase
      .from("examinations")
      .select("id, title, exam_date")
      .eq("user_id", userId)
      .in("id", examIds);
    if (error) throw new Error(error.message);
    for (const exam of data ?? []) {
      setIfPresent(targets, `exam:${exam.id}`, {
        title: exam.title as string,
        at: (exam.exam_date as string | null) ?? null,
      });
    }
  }

  if (assignmentIds.length > 0) {
    const { data: assignmentRows, error: assignmentError } = await supabase
      .from("assignments")
      .select("id, task_id")
      .eq("user_id", userId)
      .in("id", assignmentIds);
    if (assignmentError) throw new Error(assignmentError.message);

    const linkedTaskIds = [
      ...new Set(
        (assignmentRows ?? [])
          .map((row) => row.task_id as string | null)
          .filter((id): id is string => Boolean(id))
          .filter((id) => !targets.has(`task:${id}`))
      ),
    ];

    if (linkedTaskIds.length > 0) {
      const { data: linkedTasks, error: taskError } = await supabase
        .from("tasks")
        .select("id, title, due_at")
        .eq("user_id", userId)
        .in("id", linkedTaskIds);
      if (taskError) throw new Error(taskError.message);
      for (const task of linkedTasks ?? []) {
        setIfPresent(targets, `task:${task.id}`, {
          title: task.title as string,
          at: (task.due_at as string | null) ?? null,
        });
      }
    }

    for (const row of assignmentRows ?? []) {
      const linked = row.task_id
        ? targets.get(`task:${row.task_id as string}`)
        : undefined;
      targets.set(`assignment:${row.id}`, {
        title: linked?.title ?? "Assignment",
        at: linked?.at ?? null,
      });
    }
  }

  return reminders.map((reminder) => decorate(reminder, targets));
}

function decorate(
  reminder: ReminderRecord,
  targets: Map<string, ReminderTarget>
): ReminderInboxItem {
  const target = targets.get(`${reminder.target_type}:${reminder.target_id}`);
  return {
    ...reminder,
    title:
      target?.title ?? `${capitalize(reminder.target_type)} reminder`,
    link: reminderLink(reminder.target_type),
    target_at: target?.at ?? null,
  };
}

function isQuietHour(localTime: string, start: string | null, end: string | null): boolean {
  if (!start || !end) return false;
  const current = localTime.slice(0, 5);
  const quietStart = start.slice(0, 5);
  const quietEnd = end.slice(0, 5);
  if (quietStart <= quietEnd) return current >= quietStart && current < quietEnd;
  return current >= quietStart || current < quietEnd;
}

/**
 * Dispatch worker step: claims due reminders and marks them delivered.
 * Actual web push/email transports are transport adapters layered on top of
 * this queue; the deterministic claim/update logic is what guarantees no
 * duplicate delivery.
 */
export async function dispatchDueReminders(
  userId: string,
  nowIso = new Date().toISOString(),
  db?: SupabaseClient
): Promise<{ dispatched: ReminderRecord[]; deferred: ReminderRecord[] }> {
  const preferences = await getUserPreferences(userId, db);
  const localTime = timeFromInstant(nowIso, preferences.timezone).slice(0, 5);
  const quiet = isQuietHour(
    localTime,
    preferences.quiet_hours_start,
    preferences.quiet_hours_end
  );

  const supabase = db ?? (await createSupabaseServerClient());
  if (!supabase) {
    const due = demoReminders.filter(
      (reminder) =>
        reminder.user_id === userId &&
        (reminder.status === "pending" || reminder.status === "queued") &&
        new Date(reminder.remind_at).getTime() <= new Date(nowIso).getTime() + 60000
    );
    const dispatched: ReminderRecord[] = [];
    const deferred: ReminderRecord[] = [];
    for (const reminder of due) {
      if (quiet && reminder.channel !== "in_app") {
        reminder.status = "queued";
        deferred.push(reminder);
        continue;
      }
      reminder.status = "sent";
      reminder.sent_at = nowIso;
      const delivery = await deliverReminder(userId, reminder, db);
      if (
        !delivery.delivered &&
        (delivery.skipped === "push-send-failed" ||
          delivery.skipped === "email-send-failed")
      ) {
        reminder.status = "failed";
      }
      dispatched.push(reminder);
      log("info", "reminder.dispatched", {
        userId,
        reminderId: reminder.id,
        channel: reminder.channel,
        delivery: delivery.delivered ? "delivered" : delivery.skipped ?? "skipped",
      });
    }
    return { dispatched, deferred };
  }

  // Quiet hours park reminders as `queued`. They must be picked up again once
  // quiet hours end, so both statuses are dispatchable and claimable.
  const { data, error } = await supabase
    .from("reminders")
    .select("*")
    .eq("user_id", userId)
    .in("status", ["pending", "queued"])
    .lte("remind_at", new Date(new Date(nowIso).getTime() + 60000).toISOString())
    .limit(100);
  if (error) throw new Error(error.message);

  const dispatched: ReminderRecord[] = [];
  const deferred: ReminderRecord[] = [];
  for (const reminder of (data ?? []) as ReminderRecord[]) {
    if (quiet && reminder.channel !== "in_app") {
      if (reminder.status !== "queued") {
        const { error: queueError } = await supabase
          .from("reminders")
          .update({ status: "queued" })
          .eq("id", reminder.id)
          .eq("status", "pending");
        if (queueError) throw new Error(queueError.message);
      }
      deferred.push(reminder);
      continue;
    }

    const { data: claimed, error: claimError } = await supabase
      .from("reminders")
      .update({ status: "sent", sent_at: nowIso })
      .eq("id", reminder.id)
      .in("status", ["pending", "queued"])
      .select()
      .maybeSingle();
    if (claimError) throw new Error(claimError.message);
    if (!claimed) continue; // another worker claimed it first
    const delivery = await deliverReminder(
      userId,
      claimed as ReminderRecord,
      db
    );
    if (
      !delivery.delivered &&
      (delivery.skipped === "push-send-failed" ||
        delivery.skipped === "email-send-failed")
    ) {
      await supabase
        .from("reminders")
        .update({ status: "failed" })
        .eq("id", reminder.id);
    }
    dispatched.push(claimed as ReminderRecord);
    log("info", "reminder.dispatched", {
      userId,
      reminderId: reminder.id,
      channel: reminder.channel,
      delivery: delivery.delivered ? "delivered" : delivery.skipped ?? "skipped",
    });
  }

  return { dispatched, deferred };
}

/**
 * Worker entry point for one user. The caller must already have verified the
 * cron secret; this never falls back to the signed-in cookie client because a
 * scheduler has no session and the row rules would silently return zero rows.
 */
export async function dispatchDueRemindersForWorker(
  userId: string,
  nowIso = new Date().toISOString()
): Promise<{
  configured: boolean;
  dispatched: ReminderRecord[];
  deferred: ReminderRecord[];
}> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return { configured: false, dispatched: [], deferred: [] };
  }

  const result = await dispatchDueReminders(userId, nowIso, admin);
  return { configured: true, ...result };
}

/**
 * Cron entry point: dispatches every user's due reminders without a browser
 * session. Requires the service-role key; returns a no-op when it is absent.
 */
export async function dispatchAllDueReminders(
  nowIso = new Date().toISOString()
): Promise<{
  users: number;
  user_ids: string[];
  dispatched: number;
  deferred: number;
  stalled: number;
  configured: boolean;
}> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return {
      users: 0,
      user_ids: [],
      dispatched: 0,
      deferred: 0,
      stalled: 0,
      configured: false,
    };
  }

  const { data, error } = await admin
    .from("reminders")
    .select("user_id")
    .in("status", ["pending", "queued"])
    .lte("remind_at", new Date(new Date(nowIso).getTime() + 60000).toISOString())
    .limit(2000);
  if (error) throw new Error(error.message);

  const userIds = Array.from(
    new Set(((data ?? []) as { user_id: string }[]).map((row) => row.user_id))
  );

  let dispatched = 0;
  let deferred = 0;
  let stalled = 0;
  for (const userId of userIds) {
    const result = await dispatchDueReminders(userId, nowIso, admin);
    dispatched += result.dispatched.length;
    deferred += result.deferred.length;
    // The user was selected because a reminder was due. Zero progress means the
    // worker and the database disagree (for example, row rules or a filter
    // mismatch), so surface it instead of reporting a silent success.
    if (result.dispatched.length === 0 && result.deferred.length === 0) {
      stalled += 1;
      log("warn", "reminder.worker_no_progress", { userId });
    }
  }

  return {
    users: userIds.length,
    user_ids: userIds,
    dispatched,
    deferred,
    stalled,
    configured: true,
  };
}

export async function dismissReminder(
  userId: string,
  reminderId: string
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const reminder = demoReminders.find((item) => item.id === reminderId);
    if (!reminder || reminder.user_id !== userId) return false;
    reminder.status = "dismissed";
    return true;
  }

  const { error, count } = await supabase
    .from("reminders")
    .update({ status: "dismissed" })
    .eq("id", reminderId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

export async function savePushSubscription(
  userId: string,
  input: z.infer<typeof pushSubscriptionSchema>
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const existing = demoPushSubscriptions.find((sub) => sub.endpoint === input.endpoint);
    const record = {
      id: existing?.id ?? `push-${Date.now()}`,
      user_id: userId,
      endpoint: input.endpoint,
      p256dh: input.keys.p256dh,
      auth_secret: input.keys.auth,
      user_agent: input.user_agent ?? null,
    };
    if (existing) Object.assign(existing, record);
    else demoPushSubscriptions.push(record);
    return;
  }

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: input.endpoint,
      p256dh: input.keys.p256dh,
      auth_secret: input.keys.auth,
      user_agent: input.user_agent ?? null,
    },
    { onConflict: "endpoint" }
  );
  if (error) throw new Error(error.message);
}
