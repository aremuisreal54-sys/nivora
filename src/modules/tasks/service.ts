import { createSupabaseServerClient } from "@/lib/supabase/server";
import { demoLabels, demoTasks, type LabelRecord, type TaskRecord } from "@/lib/demo-data";
import type { CreateTaskInput, UpdateTaskInput } from "./schemas";
import { nextOccurrenceAfter } from "./recurrence";
import {
  removeRemindersForTarget,
  scheduleReminder,
} from "@/modules/notifications/service";
import { getUserPreferences } from "@/modules/preferences/service";
import { triggerAutoGCalSync } from "@/modules/integrations/gcal/service";

const TASK_SELECT =
  "id, space_id, project_id, title, description, status, priority, due_at, estimated_minutes, recurrence_rule, recurrence_parent_id, completed_at, subtasks(id, title, is_completed)";

function withoutTaskExtras<T extends { reminder_minutes_before?: unknown; label_ids?: unknown }>(
  input: T
): Omit<T, "reminder_minutes_before" | "label_ids"> {
  const columns = { ...input };
  delete columns.reminder_minutes_before;
  delete columns.label_ids;
  return columns;
}

async function attachTaskLabels(
  userId: string,
  tasks: TaskRecord[]
): Promise<TaskRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase || tasks.length === 0) return tasks;

  const taskIds = tasks.map((task) => task.id);
  const { data: links, error: linkError } = await supabase
    .from("task_labels")
    .select("task_id, label_id")
    .eq("user_id", userId)
    .in("task_id", taskIds);
  if (linkError) throw new Error(linkError.message);

  const byTask = new Map<string, LabelRecord[]>();
  if (links && links.length > 0) {
    const labelIds = [...new Set(links.map((link) => link.label_id as string))];
    const { data: labels, error: labelError } = await supabase
      .from("labels")
      .select("id, name, color_hex")
      .eq("user_id", userId)
      .in("id", labelIds);
    if (labelError) throw new Error(labelError.message);

    const labelsById = new Map(
      ((labels ?? []) as LabelRecord[]).map((label) => [label.id, label])
    );
    for (const link of links) {
      const label = labelsById.get(link.label_id as string);
      if (!label) continue;
      const current = byTask.get(link.task_id as string) ?? [];
      current.push(label);
      byTask.set(link.task_id as string, current);
    }
  }

  return tasks.map((task) => ({
    ...task,
    labels: (byTask.get(task.id) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

async function syncTaskLabels(
  userId: string,
  taskId: string,
  labelIds: string[]
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const uniqueIds = [...new Set(labelIds)];
  if (!supabase) {
    const task = demoTasks.find((item) => item.id === taskId);
    if (!task) return;
    task.labels = uniqueIds
      .map((id) => demoLabels.find((label) => label.id === id))
      .filter((label): label is LabelRecord => Boolean(label));
    return;
  }

  const { error: deleteError } = await supabase
    .from("task_labels")
    .delete()
    .eq("user_id", userId)
    .eq("task_id", taskId);
  if (deleteError) throw new Error(deleteError.message);
  if (uniqueIds.length === 0) return;

  const { error: insertError } = await supabase.from("task_labels").insert(
    uniqueIds.map((label_id) => ({
      user_id: userId,
      task_id: taskId,
      label_id,
    }))
  );
  if (insertError) throw new Error(insertError.message);
}

async function syncTaskReminder(
  userId: string,
  task: TaskRecord,
  offsetMinutes?: number | null
): Promise<void> {
  await removeRemindersForTarget(userId, "task", task.id);
  if (!task.due_at || task.status === "completed" || task.status === "cancelled") return;

  const preferences = await getUserPreferences(userId);
  const minutes = offsetMinutes ?? preferences.default_reminder_minutes;
  const remindAt = new Date(new Date(task.due_at).getTime() - minutes * 60000);
  if (remindAt.getTime() <= Date.now()) return;

  await scheduleReminder(userId, {
    target_type: "task",
    target_id: task.id,
    offset_minutes: minutes,
    remind_at: remindAt.toISOString(),
    channel: "in_app",
  });
}

export async function listTasks(userId: string): Promise<TaskRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return demoTasks;
  }

  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_SELECT)
    .eq("user_id", userId)
    .is("archived_at", null)
    .order("due_at", { ascending: true, nullsFirst: false });

  if (error) throw new Error(error.message);
  return attachTaskLabels(userId, (data ?? []) as TaskRecord[]);
}

export async function createTask(
  userId: string,
  input: CreateTaskInput
): Promise<TaskRecord> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const created: TaskRecord = {
      id: `task-${Date.now()}`,
      // An omitted space (for example Quick Capture) defaults to Personal,
      // while an explicit `null` from the task form means "No space".
      space_id: input.space_id === undefined ? "space-personal" : input.space_id,
      project_id: input.project_id ?? null,
      title: input.title,
      description: input.description ?? null,
      status: input.status,
      priority: input.priority,
      due_at: input.due_at ?? null,
      estimated_minutes: input.estimated_minutes ?? null,
      recurrence_rule: input.recurrence_rule ?? null,
      subtasks: [],
      labels: [],
    };
    demoTasks.unshift(created);
    await syncTaskLabels(userId, created.id, input.label_ids ?? []);
    await syncTaskReminder(userId, created, input.reminder_minutes_before);
    triggerAutoGCalSync(userId);
    return created;
  }

  const { data, error } = await supabase
    .from("tasks")
    .insert({
      user_id: userId,
      ...withoutTaskExtras(input),
      space_id: input.space_id ?? null,
      project_id: input.project_id ?? null,
    })
    .select(TASK_SELECT)
    .single();

  if (error) throw new Error(error.message);
  const created = data as TaskRecord;
  if (input.label_ids) await syncTaskLabels(userId, created.id, input.label_ids);
  const [hydrated] = await attachTaskLabels(userId, [created]);
  await syncTaskReminder(userId, hydrated, input.reminder_minutes_before);
  triggerAutoGCalSync(userId);
  return hydrated;
}

export async function updateTask(
  userId: string,
  taskId: string,
  input: UpdateTaskInput
): Promise<TaskRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const idx = demoTasks.findIndex((t) => t.id === taskId);
    if (idx === -1) return null;
    demoTasks[idx] = { ...demoTasks[idx], ...withoutTaskExtras(input) };
    if (input.label_ids) await syncTaskLabels(userId, taskId, input.label_ids);
    if ("due_at" in input || "status" in input || "reminder_minutes_before" in input) {
      await syncTaskReminder(
        userId,
        demoTasks[idx],
        input.reminder_minutes_before
      );
    }
    triggerAutoGCalSync(userId);
    return demoTasks[idx];
  }

  const { data, error } = await supabase
    .from("tasks")
    .update({
      ...withoutTaskExtras(input),
      ...(input.status === "completed" ? { completed_at: new Date().toISOString() } : {}),
    })
    .eq("id", taskId)
    .eq("user_id", userId)
    .select(TASK_SELECT)
    .maybeSingle();

  if (error) throw new Error(error.message);
  const updated = (data as TaskRecord | null) ?? null;
  if (!updated) return null;
  if (input.label_ids) await syncTaskLabels(userId, taskId, input.label_ids);
  const [hydrated] = await attachTaskLabels(userId, [updated]);
  if ("due_at" in input || "status" in input || "reminder_minutes_before" in input) {
    await syncTaskReminder(userId, hydrated, input.reminder_minutes_before);
  }
  triggerAutoGCalSync(userId);
  return hydrated;
}

/**
 * Completes a task and, for recurring tasks, atomically creates the next
 * occurrence so completion history is preserved on the original instance.
 */
export async function completeTask(
  userId: string,
  taskId: string
): Promise<{ task: TaskRecord | null; nextTask: TaskRecord | null }> {
  const supabase = await createSupabaseServerClient();
  const nowIso = new Date().toISOString();
  const preferences = await getUserPreferences(userId);

  if (!supabase) {
    const task = demoTasks.find((item) => item.id === taskId);
    if (!task) return { task: null, nextTask: null };
    task.status = "completed";
    (task as TaskRecord & { completed_at?: string }).completed_at = nowIso;
    await syncTaskReminder(userId, task);

    let nextTask: TaskRecord | null = null;
    if (task.recurrence_rule && task.due_at) {
      const nextDue = nextOccurrenceAfter(
        task.recurrence_rule,
        task.due_at,
        task.due_at,
        preferences.timezone
      );
      if (nextDue) {
        nextTask = {
          ...task,
          id: `task-${Date.now()}`,
          due_at: nextDue,
          status: "upcoming",
          recurrence_parent_id: task.id,
          subtasks: task.subtasks.map((sub, index) => ({
            ...sub,
            id: `sub-${Date.now()}-${index}`,
            is_completed: false,
          })),
        };
        delete (nextTask as TaskRecord & { completed_at?: string }).completed_at;
        demoTasks.unshift(nextTask);
        await syncTaskReminder(userId, nextTask);
      }
    }
    return { task, nextTask };
  }

  const { data: current, error: fetchError } = await supabase
    .from("tasks")
    .select(TASK_SELECT)
    .eq("id", taskId)
    .eq("user_id", userId)
    .maybeSingle();
  if (fetchError) throw new Error(fetchError.message);
  if (!current) return { task: null, nextTask: null };
  const [sourceTask] = await attachTaskLabels(userId, [current as TaskRecord]);

  const { data: completed, error: completeError } = await supabase
    .from("tasks")
    .update({ status: "completed", completed_at: nowIso })
    .eq("id", taskId)
    .eq("user_id", userId)
    .select(TASK_SELECT)
    .single();
  if (completeError) throw new Error(completeError.message);
  const [completedTask] = await attachTaskLabels(userId, [completed as TaskRecord]);
  await syncTaskReminder(userId, completedTask);

  let nextTask: TaskRecord | null = null;
  if (sourceTask.recurrence_rule && sourceTask.due_at) {
    const nextDue = nextOccurrenceAfter(
      sourceTask.recurrence_rule,
      sourceTask.due_at,
      sourceTask.due_at,
      preferences.timezone
    );
    if (nextDue) {
      const { data: inserted, error: nextError } = await supabase
        .from("tasks")
        .insert({
          user_id: userId,
          space_id: sourceTask.space_id,
          project_id: sourceTask.project_id,
          title: sourceTask.title,
          description: sourceTask.description,
          status: "upcoming",
          priority: sourceTask.priority,
          due_at: nextDue,
          estimated_minutes: sourceTask.estimated_minutes,
          recurrence_rule: sourceTask.recurrence_rule,
          recurrence_parent_id: sourceTask.id,
        })
        .select(TASK_SELECT)
        .single();
      if (nextError) throw new Error(nextError.message);
      nextTask = inserted as TaskRecord;
      await syncTaskLabels(
        userId,
        nextTask.id,
        sourceTask.labels.map((label) => label.id)
      );

      const sourceSubtasks = sourceTask.subtasks ?? [];
      if (sourceSubtasks.length > 0) {
        const { data: insertedSubtasks, error: subtaskError } = await supabase
          .from("subtasks")
          .insert(
            sourceSubtasks.map((subtask) => ({
              user_id: userId,
              task_id: nextTask!.id,
              title: subtask.title,
              is_completed: false,
            }))
          )
          .select("id, title, is_completed");
        if (subtaskError) throw new Error(subtaskError.message);
        nextTask = {
          ...nextTask,
          subtasks: (insertedSubtasks ?? []) as TaskRecord["subtasks"],
        };
      }
      await syncTaskReminder(userId, nextTask);
      const [hydratedNext] = await attachTaskLabels(userId, [nextTask]);
      nextTask = hydratedNext;
    }
  }

  return { task: completedTask, nextTask };
}

export async function deleteTask(userId: string, taskId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  await removeRemindersForTarget(userId, "task", taskId);
  if (!supabase) {
    const idx = demoTasks.findIndex((t) => t.id === taskId);
    if (idx === -1) return false;
    demoTasks.splice(idx, 1);
    return true;
  }

  const { error, count } = await supabase
    .from("tasks")
    .delete({ count: "exact" })
    .eq("id", taskId)
    .eq("user_id", userId);

  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

export interface SubtaskInput {
  title?: string;
  is_completed?: boolean;
}

export async function addSubtask(
  userId: string,
  taskId: string,
  input: { title: string }
): Promise<TaskRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const task = demoTasks.find((item) => item.id === taskId);
    if (!task) return null;
    task.subtasks.push({
      id: `sub-${Date.now()}`,
      title: input.title,
      is_completed: false,
    });
    return task;
  }

  const { error } = await supabase.from("subtasks").insert({
    user_id: userId,
    task_id: taskId,
    title: input.title,
  });
  if (error) throw new Error(error.message);
  return getTaskWithSubtasks(userId, taskId);
}

export async function updateSubtask(
  userId: string,
  taskId: string,
  subtaskId: string,
  input: SubtaskInput
): Promise<TaskRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const task = demoTasks.find((item) => item.id === taskId);
    const subtask = task?.subtasks.find((item) => item.id === subtaskId);
    if (!task || !subtask) return null;
    Object.assign(subtask, input);
    return task;
  }

  const { error } = await supabase
    .from("subtasks")
    .update(input)
    .eq("id", subtaskId)
    .eq("task_id", taskId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return getTaskWithSubtasks(userId, taskId);
}

export async function deleteSubtask(
  userId: string,
  taskId: string,
  subtaskId: string
): Promise<TaskRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const task = demoTasks.find((item) => item.id === taskId);
    if (!task) return null;
    const index = task.subtasks.findIndex((item) => item.id === subtaskId);
    if (index === -1) return null;
    task.subtasks.splice(index, 1);
    return task;
  }

  const { error } = await supabase
    .from("subtasks")
    .delete()
    .eq("id", subtaskId)
    .eq("task_id", taskId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return getTaskWithSubtasks(userId, taskId);
}

async function getTaskWithSubtasks(
  userId: string,
  taskId: string
): Promise<TaskRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return demoTasks.find((item) => item.id === taskId) ?? null;
  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_SELECT)
    .eq("id", taskId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const task = (data as TaskRecord | null) ?? null;
  if (!task) return null;
  const [hydrated] = await attachTaskLabels(userId, [task]);
  return hydrated;
}
