import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  archiveNote,
  updateNote,
  updateNoteSchema,
} from "@/modules/notes/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const input = updateNoteSchema.parse(await request.json());
    const note = await updateNote(userId, id, input);
    if (!note) return apiError("NOT_FOUND", "Note not found", 404);
    return apiOk({ note });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const archived = await archiveNote(userId, id);
    if (!archived) return apiError("NOT_FOUND", "Note not found", 404);
    return apiOk({ archived: true });
  } catch (err) {
    return handleApiError(err);
  }
}
