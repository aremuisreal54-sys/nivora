import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { communityMaterialSchema } from "@/modules/community/schema";
import { createCommunityMaterial } from "@/modules/community/service";

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = communityMaterialSchema.parse(await request.json());
    const material = await createCommunityMaterial(userId, input);
    return apiOk({ material }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
