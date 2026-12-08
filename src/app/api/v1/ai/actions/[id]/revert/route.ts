import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { revertAction } from "@/modules/ai-nova/orchestrator";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const reverted = await revertAction(userId, id);
    if (!reverted) {
      return apiError("NOT_FOUND", "Action not found or already reverted", 404);
    }
    return apiOk({ reverted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
