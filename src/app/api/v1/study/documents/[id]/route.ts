import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { deleteStudyDocument } from "@/modules/study/service";
import { handleStudyRouteError } from "../../_shared";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const removed = await deleteStudyDocument(userId, id);
    if (!removed) return apiError("NOT_FOUND", "Study document not found", 404);
    return apiOk({ deleted: true });
  } catch (err) {
    return handleStudyRouteError(err);
  }
}
