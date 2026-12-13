import { z } from "zod";

const taskFields = {
  title: z.string().trim().min(1, "Task title is required").max(200),
  description: z.string().max(4000).nullable().optional(),
  space_id: z.string().nullable().optional(),
  project_id: z.string().nullable().optional(),
  status: z.enum(["inbox", "upcoming", "in_progress", "completed", "cancelled"]),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  due_at: z.string().datetime({ offset: true }).nullable().optional(),
  estimated_minutes: z.number().int().positive().max(1440).nullable().optional(),
  recurrence_rule: z.string().max(250).nullable().optional(),
  reminder_minutes_before: z.number().int().min(0).max(10080).nullable().optional(),
  label_ids: z.array(z.string().trim().min(1)).max(20).optional(),
};

export const createTaskSchema = z.object({
  ...taskFields,
  status: taskFields.status.default("inbox"),
  priority: taskFields.priority.default("medium"),
});

// Build updates from the default-free fields: Zod 4 applies defaults inside
// `.partial()`, which would silently reset omitted columns.
export const updateTaskSchema = z.object(taskFields).partial();

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
