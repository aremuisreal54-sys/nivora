import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { getCommunityConversation } from "@/modules/community/service";

export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);

    const groupId = request.nextUrl.searchParams.get("groupId") ?? undefined;
    const roomId = request.nextUrl.searchParams.get("roomId") ?? undefined;
    if (Boolean(groupId) === Boolean(roomId)) {
      return apiError(
        "BAD_REQUEST",
        "Provide exactly one of groupId or roomId",
        400
      );
    }

    const conversation = await getCommunityConversation(userId, {
      groupId,
      roomId,
    });
    if (!conversation) {
      return apiError("NOT_FOUND", "Conversation not found", 404);
    }
    return apiOk({ conversation });
  } catch (err) {
    return handleApiError(err);
  }
}
