import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { createNote, createNoteSchema, listNotes } from "@/modules/notes/service";

export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const q = new URL(request.url).searchParams.get("q") ?? undefined;
    const notes = await listNotes(userId, q);
    return apiOk({ notes });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const body = await request.json();
    const input = createNoteSchema.parse(body);
    const note = await createNote(userId, input);
    return apiOk({ note }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
