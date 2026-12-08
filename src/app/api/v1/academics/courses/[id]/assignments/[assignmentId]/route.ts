import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  deleteAssignment,
  updateAssignment,
  updateAssignmentSchema,
} from "@/modules/academics/service";

type RouteContext = {
  params: Promise<{ id: string; assignmentId: string }>;
};

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id, assignmentId } = await context.params;
    const input = updateAssignmentSchema.parse(await request.json());
    const assignment = await updateAssignment(userId, id, assignmentId, input);
    if (!assignment) return apiError("NOT_FOUND", "Assignment not found", 404);
    return apiOk({ assignment });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id, assignmentId } = await context.params;
    const removed = await deleteAssignment(userId, id, assignmentId);
    if (!removed) return apiError("NOT_FOUND", "Assignment not found", 404);
    return apiOk({ id: assignmentId });
  } catch (err) {
    return handleApiError(err);
  }
}
