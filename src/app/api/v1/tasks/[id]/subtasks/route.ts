import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  addSubtask,
  deleteSubtask,
  updateSubtask,
} from "@/modules/tasks/service";

const createSubtaskSchema = z.object({ title: z.string().trim().min(1).max(200) });
const updateSubtaskSchema = z.object({
  subtask_id: z.string().min(1),
  title: z.string().trim().min(1).max(200).optional(),
  is_completed: z.boolean().optional(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const { title } = createSubtaskSchema.parse(await request.json());
    const task = await addSubtask(userId, id, { title });
    if (!task) return apiError("NOT_FOUND", "Task not found", 404);
    return apiOk({ task }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const { subtask_id, ...changes } = updateSubtaskSchema.parse(await request.json());
    const task = await updateSubtask(userId, id, subtask_id, changes);
    if (!task) return apiError("NOT_FOUND", "Subtask not found", 404);
    return apiOk({ task });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const subtaskId = new URL(request.url).searchParams.get("subtask_id");
    if (!subtaskId) return apiError("BAD_REQUEST", "subtask_id is required", 400);
    const task = await deleteSubtask(userId, id, subtaskId);
    if (!task) return apiError("NOT_FOUND", "Subtask not found", 404);
    return apiOk({ task });
  } catch (err) {
    return handleApiError(err);
  }
}
