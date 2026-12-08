import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { listReminderInboxItems } from "@/modules/notifications/service";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const reminders = await listReminderInboxItems(userId);
    return apiOk({ reminders });
  } catch (err) {
    return handleApiError(err);
  }
}
