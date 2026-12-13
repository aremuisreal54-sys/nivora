import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  dispatchAllDueReminders,
  dispatchDueReminders,
} from "@/modules/notifications/service";

function secretsMatch(provided: string, expected: string): boolean {
  // Hash both values so the comparison is constant-time regardless of length.
  const providedHash = createHash("sha256").update(provided).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(providedHash, expectedHash);
}

function isCronRequest(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) return false;
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;
  return secretsMatch(authorization.slice("Bearer ".length), cronSecret);
}

/**
 * Cron worker: dispatches every user's due reminders with the service-role key.
 * Vercel Cron (or any scheduler) calls this with `Authorization: Bearer
 * CRON_SECRET`, so reminders no longer depend on someone having the app open.
 */
export async function GET(request: NextRequest) {
  try {
    if (!isCronRequest(request)) {
      return apiError("FORBIDDEN", "Invalid worker credential", 403);
    }
    const result = await dispatchAllDueReminders();
    if (!result.configured) {
      return apiError(
        "SETUP_REQUIRED",
        "SUPABASE_SERVICE_ROLE_KEY is required for background reminder dispatch.",
        503
      );
    }
    return apiOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * Dispatches due reminders. A signed-in browser session may dispatch its own
 * reminders; worker calls that target a user explicitly must present
 * CRON_SECRET as a bearer token.
 */
export async function POST(request: NextRequest) {
  try {
    const explicitUserId =
      request.headers.get("x-user-id") ??
      new URL(request.url).searchParams.get("user_id");

    let userId: string | null = null;
    if (explicitUserId) {
      if (!isCronRequest(request)) {
        return apiError("FORBIDDEN", "Invalid worker credential", 403);
      }
      userId = explicitUserId;
    } else {
      userId = await getAuthenticatedUserId();
    }

    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);
    const result = await dispatchDueReminders(userId);
    return apiOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
