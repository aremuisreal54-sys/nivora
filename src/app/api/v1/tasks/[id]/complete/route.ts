import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { completeTask } from "@/modules/tasks/service";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const result = await completeTask(userId, id);
    if (!result.task) return apiError("NOT_FOUND", "Task not found", 404);
    return apiOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
