import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import {
  exchangeCodeForTokens,
  fetchGoogleUserEmail,
} from "@/modules/integrations/gcal/client";
import {
  saveGCalConnection,
  syncCalendarWithGoogle,
} from "@/modules/integrations/gcal/service";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  const redirectBase = `${url.origin}/calendar`;

  if (oauthError) {
    return NextResponse.redirect(
      `${redirectBase}?gcal_error=${encodeURIComponent(oauthError)}`
    );
  }

  const expectedState = request.cookies.get("nivora_gcal_state")?.value;
  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(
      `${redirectBase}?gcal_error=${encodeURIComponent("Invalid OAuth state")}`
    );
  }

  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return NextResponse.redirect(`${url.origin}/login?next=/calendar`);
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    if (!tokens.refresh_token) {
      throw new Error(
        "Google did not return a refresh token. Revoke app access and reconnect."
      );
    }
    const email = await fetchGoogleUserEmail(tokens.access_token);
    await saveGCalConnection(userId, {
      email,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresInSeconds: tokens.expires_in,
    });
    await syncCalendarWithGoogle(userId);

    const response = NextResponse.redirect(`${redirectBase}?gcal=connected`);
    response.cookies.delete("nivora_gcal_state");
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Connection failed";
    return NextResponse.redirect(
      `${redirectBase}?gcal_error=${encodeURIComponent(message)}`
    );
  }
}
