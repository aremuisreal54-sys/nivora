import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/response";
import { getGoogleCalendarConfig } from "@/lib/env";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { buildGoogleAuthUrl } from "@/modules/integrations/gcal/client";

export async function GET() {
  const userId = await getAuthenticatedUserId();
  if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);

  const cfg = getGoogleCalendarConfig();
  if (!cfg.configured) {
    return apiError(
      "BAD_REQUEST",
      "Google Calendar OAuth is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local.",
      400
    );
  }

  const state = crypto.randomBytes(16).toString("hex");
  const authUrl = buildGoogleAuthUrl(state);
  const response = NextResponse.redirect(authUrl);
  response.cookies.set("nivora_gcal_state", state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return response;
}
