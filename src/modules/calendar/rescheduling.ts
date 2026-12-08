import {
  findAvailableSlots,
  type TimeInterval,
} from "./conflict-engine";

export interface ReschedulableTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  due_at: string | null;
  estimated_minutes?: number | null;
}

export interface RescheduleOperation {
  task_id: string;
  title: string;
  start_at: string;
  end_at: string;
  durationMinutes: number;
  reason: string;
}

export interface ReschedulePlan {
  operations: RescheduleOperation[];
  unscheduled: { task_id: string; title: string; reason: string }[];
}

const PRIORITY_RANK: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function prioritizeTasks(tasks: ReschedulableTask[]): ReschedulableTask[] {
  return [...tasks].sort((a, b) => {
    const rank = (PRIORITY_RANK[a.priority] ?? 4) - (PRIORITY_RANK[b.priority] ?? 4);
    if (rank !== 0) return rank;

    const aDue = a.due_at ? new Date(a.due_at).getTime() : Number.POSITIVE_INFINITY;
    const bDue = b.due_at ? new Date(b.due_at).getTime() : Number.POSITIVE_INFINITY;
    if (aDue !== bDue) return aDue - bDue;

    return (a.estimated_minutes ?? 60) - (b.estimated_minutes ?? 60);
  });
}

/**
 * Packs incomplete tasks into conflict-free work-window gaps.
 * Uses the same deterministic slot finder as NOVA's daily planning tool.
 */
export function buildReschedulePlan(input: {
  tasks: ReschedulableTask[];
  busyIntervals: TimeInterval[];
  windowStart: string;
  windowEnd: string;
  nowIso?: string;
  minDurationMinutes?: number;
  bufferMinutes?: number;
  maxTasks?: number;
}): ReschedulePlan {
  const nowMs = input.nowIso ? new Date(input.nowIso).getTime() : Date.now();
  const candidates = prioritizeTasks(
    input.tasks.filter((task) => {
      if (task.status === "completed" || task.status === "cancelled") return false;
      if (!task.due_at || task.status === "inbox") return true;
      return new Date(task.due_at).getTime() <= nowMs;
    })
  ).slice(0, input.maxTasks ?? 10);

  const busy = [...input.busyIntervals];
  const operations: RescheduleOperation[] = [];
  const unscheduled: ReschedulePlan["unscheduled"] = [];

  for (const task of candidates) {
    const durationMinutes = Math.min(240, Math.max(15, task.estimated_minutes ?? 60));
    const slots = findAvailableSlots(
      input.windowStart,
      input.windowEnd,
      busy,
      Math.min(durationMinutes, input.minDurationMinutes ?? 15),
      input.bufferMinutes ?? 10
    );
    const slot = slots.find((candidate) => candidate.durationMinutes >= durationMinutes);

    if (!slot) {
      unscheduled.push({
        task_id: task.id,
        title: task.title,
        reason: "No conflict-free slot of sufficient length in the working window.",
      });
      continue;
    }

    const endMs = new Date(slot.start_at).getTime() + durationMinutes * 60000;
    const endAt = new Date(endMs).toISOString();
    operations.push({
      task_id: task.id,
      title: task.title,
      start_at: slot.start_at,
      end_at: endAt,
      durationMinutes,
      reason: `Packed into a ${slot.durationMinutes}m conflict-free window by priority.`,
    });
    busy.push({
      id: `proposed-${task.id}`,
      title: task.title,
      start_at: slot.start_at,
      end_at: endAt,
      is_busy: true,
    });
  }

  return { operations, unscheduled };
}
