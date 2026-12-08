import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  AttachmentInputError,
  AttachmentSetupError,
  attachmentTargetSchema,
  listAttachments,
  uploadAttachment,
} from "@/modules/attachments/service";

export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { searchParams } = new URL(request.url);
    const rawType = searchParams.get("target_type");
    const targetType = rawType ? attachmentTargetSchema.parse(rawType) : undefined;
    const targetId = searchParams.get("target_id") ?? undefined;
    const attachments = await listAttachments(userId, targetType, targetId);
    return apiOk({ attachments });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return apiError("BAD_REQUEST", "A file is required.", 400);
    }
    const targetType = attachmentTargetSchema.parse(
      String(form.get("target_type") ?? "")
    );
    const targetId = String(form.get("target_id") ?? "");
    const attachment = await uploadAttachment(userId, {
      target_type: targetType,
      target_id: targetId,
      file,
    });
    return apiOk({ attachment }, 201);
  } catch (err) {
    if (err instanceof AttachmentInputError) {
      return apiError("BAD_REQUEST", err.message, 400);
    }
    if (err instanceof AttachmentSetupError) {
      return apiError("BAD_REQUEST", err.message, 400);
    }
    return handleApiError(err);
  }
}

export const runtime = "nodejs";
export const maxDuration = 30;
