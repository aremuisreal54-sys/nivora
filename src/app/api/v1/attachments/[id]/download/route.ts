import { NextRequest, NextResponse } from "next/server";
import { apiError, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  createAttachmentDownloadUrl,
  getAttachment,
} from "@/modules/attachments/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const { id } = await context.params;
    const attachment = await getAttachment(userId, id);
    if (!attachment) return apiError("NOT_FOUND", "Attachment not found", 404);

    // Demo uploads live in memory as data URLs; decode them so the browser
    // receives a normal file response instead of navigating to a data: URL.
    if (attachment.data_url) {
      const [meta, base64] = attachment.data_url.split(",");
      const mimeType =
        /data:([^;]+)/.exec(meta)?.[1] ??
        attachment.mime_type ??
        "application/octet-stream";
      const bytes = Buffer.from(base64 ?? "", "base64");
      return new NextResponse(bytes, {
        headers: {
          "Content-Type": mimeType,
          "Content-Disposition": `attachment; filename="${encodeURIComponent(
            attachment.file_name
          )}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const signed = await createAttachmentDownloadUrl(userId, id);
    if (!signed) return apiError("NOT_FOUND", "Attachment not found", 404);
    return NextResponse.redirect(signed.url);
  } catch (err) {
    return handleApiError(err);
  }
}
