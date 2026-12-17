import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isDemoModeEnabled, isSupabaseConfigured } from "@/lib/env";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const configured = isSupabaseConfigured();
  const pathname = request.nextUrl.pathname;
  const isApi = pathname.startsWith("/api");
  const isLogin = pathname === "/login";
  const isAuthPage =
    isLogin || pathname === "/verify-email" || pathname === "/reset-password";

  // Never silently fall back to the shared no-login demo user. Demo mode must
  // be explicitly enabled and is unavailable in production.
  if (!configured) {
    if (!isDemoModeEnabled()) {
      if (isApi) {
        return NextResponse.json(
          { ok: false, error: { code: "SETUP_REQUIRED", message: "Authentication is not configured for this deployment." } },
          { status: 503, headers: { "Cache-Control": "no-store" } }
        );
      }
      if (!isAuthPage) {
        const redirectUrl = request.nextUrl.clone();
        redirectUrl.pathname = "/login";
        redirectUrl.search = "";
        redirectUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
        return NextResponse.redirect(redirectUrl);
      }
    }
    return response;
  }

  // Confirmation and recovery redirects must reach their handler before the
  // session gate turns them into a login redirect.
  if (pathname.startsWith("/auth/")) {
    return response;
  }

  // Supabase can fall back to the project's Site URL instead of the requested
  // redirect. If a code lands on a protected page, hand it to the callback
  // handler before the login redirect drops the query string.
  if (
    request.method === "GET" &&
    (request.nextUrl.searchParams.has("code") ||
      request.nextUrl.searchParams.has("token_hash"))
  ) {
    const callbackUrl = request.nextUrl.clone();
    callbackUrl.pathname = "/auth/callback";
    return NextResponse.redirect(callbackUrl);
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: {
            name: string;
            value: string;
            options: CookieOptions;
          }[]
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && (isLogin || pathname === "/verify-email")) {
    const redirect = NextResponse.redirect(new URL("/", request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  if (!user && !isApi && !isAuthPage) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.search = "";
    redirectUrl.searchParams.set(
      "next",
      `${pathname}${request.nextUrl.search}`
    );
    const redirect = NextResponse.redirect(redirectUrl);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  return response;
}
