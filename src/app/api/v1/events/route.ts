import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { deleteEvent, updateEvent, updateEventSchema } from "@/modules/calendar/service";

const patchBodySchema = updateEventSchema.extend({
  id: z.string().min(1),
  allow_overlap: z.boolean().default(false),
});

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id, allow_overlap, ...changes } = patchBodySchema.parse(await request.json());
    const result = await updateEvent(userId, id, changes, allow_overlap);
    if (!result.updated) {
      if (result.conflictResult.hasConflict) {
        return apiError(
          "CONFLICT_DETECTED",
          "Event overlaps with an existing commitment.",
          409,
          result.conflictResult
        );
      }
      return apiError("NOT_FOUND", "Event not found", 404);
    }
    return apiOk({ event: result.updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return apiError("BAD_REQUEST", "id is required", 400);
    const deleted = await deleteEvent(userId, id);
    if (!deleted) return apiError("NOT_FOUND", "Event not found", 404);
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
