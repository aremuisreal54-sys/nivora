import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  updateAcademicSession,
  updateAcademicSessionSchema,
} from "@/modules/academics/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const input = updateAcademicSessionSchema.parse(await request.json());
    const session = await updateAcademicSession(userId, id, input);
    if (!session) return apiError("NOT_FOUND", "Academic session not found", 404);
    return apiOk({ session });
  } catch (err) {
    return handleApiError(err);
  }
}
