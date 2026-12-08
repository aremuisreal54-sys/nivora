import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  addExam,
  createExamSchema,
  deleteExam,
} from "@/modules/academics/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const input = createExamSchema.parse(await request.json());
    const exam = await addExam(userId, id, input);
    if (!exam) return apiError("NOT_FOUND", "Course not found", 404);
    return apiOk({ exam }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const examId = new URL(request.url).searchParams.get("exam_id");
    if (!examId) return apiError("BAD_REQUEST", "exam_id is required", 400);
    const deleted = await deleteExam(userId, id, examId);
    if (!deleted) return apiError("NOT_FOUND", "Exam not found", 404);
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
