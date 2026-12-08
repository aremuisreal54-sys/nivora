import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  createCourse,
  createCourseSchema,
  listCourses,
} from "@/modules/academics/service";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const courses = await listCourses(userId);
    return apiOk({ courses });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = createCourseSchema.parse(await request.json());
    const course = await createCourse(userId, input);
    return apiOk({ course }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
