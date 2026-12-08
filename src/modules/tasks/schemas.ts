import { z } from "zod";

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(200),
  description: z.string().max(4000).nullable().optional(),
  space_id: z.string().nullable().optional(),
  project_id: z.string().nullable().optional(),
  status: z
    .enum(["inbox", "upcoming", "in_progress", "completed", "cancelled"])
    .default("inbox"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  due_at: z.string().datetime({ offset: true }).nullable().optional(),
  estimated_minutes: z.number().int().positive().max(1440).nullable().optional(),
  recurrence_rule: z.string().max(250).nullable().optional(),
  reminder_minutes_before: z.number().int().min(0).max(10080).nullable().optional(),
  label_ids: z.array(z.string().trim().min(1)).max(20).optional(),
});

export const updateTaskSchema = createTaskSchema.partial();

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
