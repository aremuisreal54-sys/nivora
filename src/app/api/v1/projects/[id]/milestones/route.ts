import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  addMilestone,
  createMilestoneSchema,
  deleteMilestone,
  updateMilestone,
  updateMilestoneSchema,
} from "@/modules/projects/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const input = createMilestoneSchema.parse(await request.json());
    const milestone = await addMilestone(userId, id, input);
    if (!milestone) return apiError("NOT_FOUND", "Project not found", 404);
    return apiOk({ milestone }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const body = await request.json();
    const milestoneId = typeof body?.milestone_id === "string" ? body.milestone_id : "";
    if (!milestoneId) return apiError("BAD_REQUEST", "milestone_id is required", 400);
    const input = updateMilestoneSchema.parse({
      title: body.title,
      due_date: body.due_date,
      is_completed: body.is_completed,
    });
    const milestone = await updateMilestone(userId, id, milestoneId, input);
    if (!milestone) return apiError("NOT_FOUND", "Milestone not found", 404);
    return apiOk({ milestone });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const milestoneId = new URL(request.url).searchParams.get("milestone_id");
    if (!milestoneId) return apiError("BAD_REQUEST", "milestone_id is required", 400);
    const deleted = await deleteMilestone(userId, id, milestoneId);
    if (!deleted) return apiError("NOT_FOUND", "Milestone not found", 404);
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
