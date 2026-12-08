import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  createEventSchema,
  createEventWithConflictCheck,
  listUnifiedCalendar,
} from "@/modules/calendar/service";

export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { searchParams } = new URL(request.url);
    const start = searchParams.get("start") ?? undefined;
    const end = searchParams.get("end") ?? undefined;
    const unified = await listUnifiedCalendar(userId, start, end);
    return apiOk(unified);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const body = await request.json();
    const { allow_overlap, ...rest } = body;
    const input = createEventSchema.parse(rest);
    const result = await createEventWithConflictCheck(
      userId,
      input,
      Boolean(allow_overlap)
    );
    if (!result.created) {
      return apiError(
        "CONFLICT_DETECTED",
        "Event overlaps with an existing calendar commitment.",
        409,
        result.conflictResult
      );
    }
    return apiOk({ event: result.created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
