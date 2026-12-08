import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { updateCommunityRoomSchema } from "@/modules/community/schema";
import { updateCommunityRoom } from "@/modules/community/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const input = updateCommunityRoomSchema.parse(await request.json());
    await updateCommunityRoom(userId, id, input.action);
    return apiOk({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
