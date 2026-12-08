import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  SpaceNameConflictError,
  createLifeSpace,
  createSpaceSchema,
  listLifeSpaces,
} from "@/modules/spaces/service";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const spaces = await listLifeSpaces(userId);
    return apiOk({ spaces });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const body = await request.json();
    const input = createSpaceSchema.parse(body);
    const space = await createLifeSpace(userId, input);
    return apiOk({ space }, 201);
  } catch (err) {
    if (err instanceof SpaceNameConflictError) {
      return apiError("CONFLICT_DETECTED", err.message, 409);
    }
    return handleApiError(err);
  }
}
