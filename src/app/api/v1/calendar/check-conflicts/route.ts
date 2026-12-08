import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { checkCalendarConflicts } from "@/modules/calendar/service";

const conflictCheckSchema = z.object({
  start_at: z.string().datetime({ offset: true }),
  end_at: z.string().datetime({ offset: true }),
  exclude_id: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { start_at, end_at, exclude_id } = conflictCheckSchema.parse(await request.json());
    const result = await checkCalendarConflicts(userId, {
      start_at,
      end_at,
      excludeId: exclude_id,
    });
    return apiOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
