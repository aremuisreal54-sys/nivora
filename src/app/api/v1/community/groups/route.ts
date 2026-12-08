import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { createCommunityGroupSchema } from "@/modules/community/schema";
import { createCommunityGroup } from "@/modules/community/service";

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = createCommunityGroupSchema.parse(await request.json());
    const groupId = await createCommunityGroup(userId, input);
    return apiOk({ groupId }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
