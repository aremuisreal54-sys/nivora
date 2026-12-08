import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  SpaceNameConflictError,
  deleteLifeSpace,
  updateLifeSpace,
  updateSpaceSchema,
} from "@/modules/spaces/service";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const body = await request.json();
    const input = updateSpaceSchema.parse(body);
    const space = await updateLifeSpace(userId, id, input);
    if (!space) return apiError("NOT_FOUND", "Life space not found", 404);
    return apiOk({ space });
  } catch (err) {
    if (err instanceof SpaceNameConflictError) {
      return apiError("CONFLICT_DETECTED", err.message, 409);
    }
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
    const deleted = await deleteLifeSpace(userId, id);
    if (!deleted) return apiError("NOT_FOUND", "Life space not found", 404);
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
