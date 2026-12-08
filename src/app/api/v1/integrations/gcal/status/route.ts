import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  getGCalStatus,
  updateGCalSettings,
} from "@/modules/integrations/gcal/service";

const updateSchema = z.object({
  sync_enabled: z.boolean().optional(),
  target_mode: z.enum(["primary", "nivora"]).optional(),
});

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const status = await getGCalStatus(userId);
    return apiOk(status);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const body = updateSchema.parse(await request.json());
    const status = await updateGCalSettings(userId, body);
    return apiOk(status);
  } catch (err) {
    return handleApiError(err);
  }
}
