import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { dismissReminder } from "@/modules/notifications/service";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const dismissed = await dismissReminder(userId, id);
    if (!dismissed) return apiError("NOT_FOUND", "Reminder not found", 404);
    return apiOk({ dismissed: true });
  } catch (err) {
    return handleApiError(err);
  }
}
