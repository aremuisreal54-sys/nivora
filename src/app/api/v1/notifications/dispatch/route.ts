import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { dispatchDueReminders } from "@/modules/notifications/service";

/**
 * Dispatches due reminders. A signed-in browser session may dispatch its own
 * reminders; worker calls that target a user explicitly must present
 * CRON_SECRET as a bearer token.
 */
export async function POST(request: NextRequest) {
  try {
    const explicitUserId =
      request.headers.get("x-user-id") ??
      new URL(request.url).searchParams.get("user_id");

    let userId: string | null = null;
    if (explicitUserId) {
      const cronSecret = process.env.CRON_SECRET;
      const authorization = request.headers.get("authorization");
      if (!cronSecret || authorization !== `Bearer ${cronSecret}`) {
        return apiError("FORBIDDEN", "Invalid worker credential", 403);
      }
      userId = explicitUserId;
    } else {
      userId = await getAuthenticatedUserId();
    }

    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const result = await dispatchDueReminders(userId);
    return apiOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
