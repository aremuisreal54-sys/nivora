import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  updateSemester,
  updateSemesterSchema,
} from "@/modules/academics/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const input = updateSemesterSchema.parse(await request.json());
    const semester = await updateSemester(userId, id, input);
    if (!semester) return apiError("NOT_FOUND", "Semester not found", 404);
    return apiOk({ semester });
  } catch (err) {
    return handleApiError(err);
  }
}
