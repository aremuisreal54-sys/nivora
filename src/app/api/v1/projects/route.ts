import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  createProject,
  createProjectSchema,
  listProjects,
} from "@/modules/projects/service";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const projects = await listProjects(userId);
    return apiOk({ projects });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const body = await request.json();
    const input = createProjectSchema.parse(body);
    const project = await createProject(userId, input);
    return apiOk({ project }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
