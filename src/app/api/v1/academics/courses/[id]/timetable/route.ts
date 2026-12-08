import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  addClassSession,
  createClassSessionSchema,
  deleteClassSession,
} from "@/modules/academics/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const input = createClassSessionSchema.parse(await request.json());
    const session = await addClassSession(userId, id, input);
    if (!session) return apiError("NOT_FOUND", "Course not found", 404);
    return apiOk({ session }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const sessionId = new URL(request.url).searchParams.get("session_id");
    if (!sessionId) return apiError("BAD_REQUEST", "session_id is required", 400);
    const deleted = await deleteClassSession(userId, id, sessionId);
    if (!deleted) return apiError("NOT_FOUND", "Class session not found", 404);
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
