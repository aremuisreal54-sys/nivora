import type { TaskRecord } from "@/lib/demo-data";

/** Applies the optional life-space filter used by the Tasks workspace. */
export function filterTasksBySpace(
  tasks: TaskRecord[],
  spaceId: string | null
): TaskRecord[] {
  if (!spaceId) return tasks;
  return tasks.filter((task) => task.space_id === spaceId);
}

/** Applies the optional label filter used by the Tasks workspace. */
export function filterTasksByLabel(
  tasks: TaskRecord[],
  labelId: string | null
): TaskRecord[] {
  if (!labelId) return tasks;
  return tasks.filter((task) =>
    (task.labels ?? []).some((label) => label.id === labelId)
  );
}
