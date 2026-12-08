import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { timeBlockTask } from "@/modules/calendar/service";

const timeBlockSchema = z.object({
  start_at: z.string().datetime({ offset: true }),
  end_at: z.string().datetime({ offset: true }),
  space_id: z.string().nullable().optional(),
  category: z
    .enum([
      "academic",
      "personal",
      "professional",
      "meetings",
      "projects",
      "health_fitness",
      "spiritual",
    ])
    .optional(),
  location: z.string().max(250).nullable().optional(),
  allow_overlap: z.boolean().default(false),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const input = timeBlockSchema.parse(await request.json());
    const result = await timeBlockTask(userId, id, input);
    if (!result) return apiError("NOT_FOUND", "Task not found", 404);
    if (!result.created) {
      return apiError(
        "CONFLICT_DETECTED",
        "Time block overlaps with an existing commitment.",
        409,
        result.conflictResult
      );
    }
    return apiOk({ event: result.created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
