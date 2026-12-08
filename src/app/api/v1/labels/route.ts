import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { createLabelSchema } from "@/modules/labels/schema";
import { createLabel, listLabels } from "@/modules/labels/service";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const labels = await listLabels(userId);
    return apiOk({ labels });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = createLabelSchema.parse(await request.json());
    const label = await createLabel(userId, input);
    return apiOk({ label }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
