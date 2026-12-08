import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { generateStudySchema } from "@/modules/study/schema";
import { generateStudyMaterial } from "@/modules/study/service";
import { handleStudyRouteError } from "../_shared";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);

    const input = generateStudySchema.parse(await request.json());
    const result = await generateStudyMaterial(userId, input);
    return apiOk({ result });
  } catch (err) {
    return handleStudyRouteError(err);
  }
}
