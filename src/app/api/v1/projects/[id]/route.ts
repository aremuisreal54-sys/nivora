import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  archiveProject,
  updateProject,
  updateProjectSchema,
} from "@/modules/projects/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const input = updateProjectSchema.parse(await request.json());
    const project = await updateProject(userId, id, input);
    if (!project) return apiError("NOT_FOUND", "Project not found", 404);
    return apiOk({ project });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const archived = await archiveProject(userId, id);
    if (!archived) return apiError("NOT_FOUND", "Project not found", 404);
    return apiOk({ archived: true });
  } catch (err) {
    return handleApiError(err);
  }
}
