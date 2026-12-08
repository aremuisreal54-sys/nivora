import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { communityMessageSchema } from "@/modules/community/schema";
import { sendCommunityMessage } from "@/modules/community/service";

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = communityMessageSchema.parse(await request.json());
    const message = await sendCommunityMessage(userId, input);
    return apiOk({ message }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
