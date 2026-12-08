import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { updateTaskSchema } from "@/modules/tasks/schemas";
import { deleteTask, updateTask } from "@/modules/tasks/service";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const body = await request.json();
    const input = updateTaskSchema.parse(body);
    const task = await updateTask(userId, id, input);
    if (!task) return apiError("NOT_FOUND", "Task not found", 404);
    return apiOk({ task });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const deleted = await deleteTask(userId, id);
    if (!deleted) return apiError("NOT_FOUND", "Task not found", 404);
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
