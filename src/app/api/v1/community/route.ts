import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { getCommunityOverview } from "@/modules/community/service";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    return apiOk({ community: await getCommunityOverview(userId) });
  } catch (err) {
    return handleApiError(err);
  }
}
