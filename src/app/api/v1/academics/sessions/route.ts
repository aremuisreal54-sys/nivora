import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  createAcademicSession,
  createAcademicSessionSchema,
  listAcademicSessions,
} from "@/modules/academics/service";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const sessions = await listAcademicSessions(userId);
    return apiOk({ sessions });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const input = createAcademicSessionSchema.parse(await request.json());
    const session = await createAcademicSession(userId, input);
    return apiOk({ session }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
