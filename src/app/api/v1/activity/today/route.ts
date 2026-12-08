import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  getActivityOverview,
  saveDailyActivity,
} from "@/modules/activity/service";
import { updateDailyActivitySchema } from "@/modules/activity/schema";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    return apiOk(await getActivityOverview(userId));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = updateDailyActivitySchema.parse(await request.json());
    return apiOk(await saveDailyActivity(userId, input));
  } catch (err) {
    return handleApiError(err);
  }
}
