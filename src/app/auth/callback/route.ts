import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/user-display";

/**
 * Handles Supabase auth redirects (email confirmation, magic links, recovery).
 *
 * Supabase's PKCE flow appends `?code=...`; older templates can send
 * `?token_hash=...&type=...`. Both are exchanged for a cookie-backed session so
 * the middleware sees a signed-in user on the next request.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNextPath(searchParams.get("next"));
  const errorDescription =
    searchParams.get("error_description") || searchParams.get("error");

  if (errorDescription) {
    return redirectToLogin(origin, errorDescription, next);
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return redirectToLogin(
      origin,
      "Supabase is not configured, so that link cannot be completed.",
      next
    );
  }

  const code = searchParams.get("code");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, origin));
    }
  }

  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (!error) {
      return NextResponse.redirect(new URL(next, origin));
    }
  }

  return redirectToLogin(
    origin,
    "That confirmation link is invalid or has expired. Sign in if you already confirmed, or request a new email below.",
    next
  );
}

function redirectToLogin(origin: string, message: string, next: string) {
  const url = new URL("/login", origin);
  url.searchParams.set("error", message);
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}
