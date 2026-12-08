import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  getUserPreferences,
  updatePreferencesSchema,
  updateUserPreferences,
} from "@/modules/preferences/service";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    return apiOk({ preferences: await getUserPreferences(userId) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = updatePreferencesSchema.parse(await request.json());
    const preferences = await updateUserPreferences(userId, input);
    return apiOk({ preferences });
  } catch (err) {
    return handleApiError(err);
  }
}
