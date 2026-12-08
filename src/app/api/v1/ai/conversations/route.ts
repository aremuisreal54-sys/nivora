import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { listConversations } from "@/modules/ai-nova/history";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const conversations = await listConversations(userId);
    return apiOk({ conversations });
  } catch (err) {
    return handleApiError(err);
  }
}
