import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { uploadStudyDocumentSchema } from "@/modules/study/schema";
import {
  createStudyDocument,
  listStudyDocuments,
} from "@/modules/study/service";
import { handleStudyRouteError } from "../_shared";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const documents = await listStudyDocuments(userId);
    return apiOk({ documents });
  } catch (err) {
    return handleStudyRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return apiError(
        "BAD_REQUEST",
        "Attach a PDF file in the multipart field named “file”.",
        400
      );
    }

    const rawTitle = form.get("title");
    const input = uploadStudyDocumentSchema.parse({
      title: typeof rawTitle === "string" && rawTitle.trim() ? rawTitle : undefined,
    });

    const document = await createStudyDocument(userId, file, input.title);
    return apiOk({ document }, 201);
  } catch (err) {
    return handleStudyRouteError(err);
  }
}
