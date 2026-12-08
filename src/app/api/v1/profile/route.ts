import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  getUserProfile,
  updateProfileSchema,
  updateUserProfile,
} from "@/modules/profile/service";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    return apiOk({ profile: await getUserProfile(userId) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = updateProfileSchema.parse(await request.json());
    return apiOk({ profile: await updateUserProfile(userId, input) });
  } catch (err) {
    return handleApiError(err);
  }
}
