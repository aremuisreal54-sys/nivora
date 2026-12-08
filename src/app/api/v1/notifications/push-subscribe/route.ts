import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  pushSubscriptionSchema,
  savePushSubscription,
} from "@/modules/notifications/service";

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = pushSubscriptionSchema.parse(await request.json());
    await savePushSubscription(userId, input);
    return apiOk({ subscribed: true }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
