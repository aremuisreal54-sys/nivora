import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { updateCommunityGroupSchema } from "@/modules/community/schema";
import { joinCommunityGroup } from "@/modules/community/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    updateCommunityGroupSchema.parse(await request.json());
    await joinCommunityGroup(userId, id);
    return apiOk({ joined: true });
  } catch (err) {
    return handleApiError(err);
  }
}
