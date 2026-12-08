import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  createAssignmentSchema,
  createAssignmentWithTask,
} from "@/modules/academics/service";

type RouteContext = { params: Promise<{ id: string }> };

const bodySchema = createAssignmentSchema.omit({ course_id: true });
const dueDateSchema = z.object({ due_at: z.string().min(1) });

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const body = await request.json();
    const due = dueDateSchema.parse(body);
    const rest = bodySchema.parse(body);
    const assignment = await createAssignmentWithTask(userId, {
      ...rest,
      course_id: id,
      due_at: new Date(due.due_at).toISOString(),
    });
    return apiOk({ assignment }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
