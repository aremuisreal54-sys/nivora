import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { approveProposal } from "@/modules/ai-nova/orchestrator";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const proposal = await approveProposal(userId, id);
    if (!proposal) {
      return apiError("NOT_FOUND", "Proposal not found or already resolved", 404);
    }
    return apiOk({ proposal });
  } catch (err) {
    return handleApiError(err);
  }
}
