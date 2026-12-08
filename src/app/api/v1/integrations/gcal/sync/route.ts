import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { syncCalendarWithGoogle } from "@/modules/integrations/gcal/service";

export async function POST() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const summary = await syncCalendarWithGoogle(userId);
    return apiOk(summary);
  } catch (err) {
    return handleApiError(err);
  }
}
