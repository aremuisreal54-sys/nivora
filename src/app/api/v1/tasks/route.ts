import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { createTaskSchema } from "@/modules/tasks/schemas";
import { createTask, listTasks } from "@/modules/tasks/service";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const tasks = await listTasks(userId);
    return apiOk({ tasks });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const body = await request.json();
    const input = createTaskSchema.parse(body);
    const task = await createTask(userId, input);
    return apiOk({ task }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
