import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { disconnectGCal } from "@/modules/integrations/gcal/service";

export async function POST() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    await disconnectGCal(userId);
    return apiOk({ disconnected: true });
  } catch (err) {
    return handleApiError(err);
  }
}
