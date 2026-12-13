import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { authorizeCommunityCall } from "@/modules/community/service";

const KINDS = ["group", "room", "direct"] as const;
type CallKindParam = (typeof KINDS)[number];

function parseKind(value: string | null): CallKindParam | null {
  return KINDS.includes(value as CallKindParam)
    ? (value as CallKindParam)
    : null;
}

export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);

    const kind = parseKind(request.nextUrl.searchParams.get("kind"));
    const id = request.nextUrl.searchParams.get("id")?.trim();
    if (!kind || !id) {
      return apiError(
        "BAD_REQUEST",
        "Provide kind (group, room, or direct) and id",
        400
      );
    }

    const authorization = await authorizeCommunityCall(userId, { kind, id });
    return apiOk({ authorization });
  } catch (err) {
    return handleApiError(err);
  }
}
