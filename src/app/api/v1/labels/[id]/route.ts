import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { updateLabelSchema } from "@/modules/labels/schema";
import { deleteLabel, updateLabel } from "@/modules/labels/service";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const input = updateLabelSchema.parse(await request.json());
    const label = await updateLabel(userId, id, input);
    if (!label) return apiError("NOT_FOUND", "Label not found", 404);
    return apiOk({ label });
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
    const removed = await deleteLabel(userId, id);
    if (!removed) return apiError("NOT_FOUND", "Label not found", 404);
    return apiOk({ removed: true });
  } catch (err) {
    return handleApiError(err);
  }
}
