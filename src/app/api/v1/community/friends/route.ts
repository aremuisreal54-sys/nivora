import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { sendFriendRequestSchema } from "@/modules/community/schema";
import { sendCommunityFriendRequest } from "@/modules/community/service";

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = sendFriendRequestSchema.parse(await request.json());
    await sendCommunityFriendRequest(userId, input.user_id);
    return apiOk({ sent: true }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
