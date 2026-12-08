import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  createSemester,
  createSemesterSchema,
  listSemesters,
} from "@/modules/academics/service";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const semesters = await listSemesters(userId);
    return apiOk({ semesters });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = createSemesterSchema.parse(await request.json());
    const semester = await createSemester(userId, input);
    return apiOk({ semester }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
