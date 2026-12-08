import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { createCommunityRoomSchema } from "@/modules/community/schema";
import { createCommunityRoom } from "@/modules/community/service";

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = createCommunityRoomSchema.parse(await request.json());
    const roomId = await createCommunityRoom(userId, input);
    return apiOk({ roomId }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
