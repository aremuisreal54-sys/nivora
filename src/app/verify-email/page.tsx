"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { safeNextPath } from "@/lib/user-display";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function VerifyEmailPage() {
  const router = useRouter();
  const supabaseAvailable = isSupabaseConfigured();
  const [email, setEmail] = useState("");
  const [nextPath, setNextPath] = useState("/");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const emailParam = params.get("email")?.trim() ?? "";
    if (emailParam) setEmail(emailParam);
    setNextPath(safeNextPath(params.get("next")));
    if (params.get("resent") === "1") {
      setMessage("A new confirmation code was sent. Check your inbox for the latest email.");
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active || !data.session) return;
        return supabase.auth.getUser().then(({ data: userData }) => {
          if (active && userData.user) router.replace(safeNextPath(params.get("next")));
        });
      })
      .catch(() => {
        // Stay on the verification screen.
      });
    return () => {
      active = false;
    };
  }, [router]);

  function callbackUrl(target: string) {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return `${origin}/auth/callback?next=${encodeURIComponent(target)}`;
  }

  function friendlyAuthError(raw: string): string {
    const lower = raw.toLowerCase();
    if (lower.includes("expired") || lower.includes("invalid")) {
      return "That code is invalid or has expired. Check the newest email, or resend a new code.";
    }
    if (lower.includes("rate limit") || lower.includes("too many")) {
      return "Too many attempts right now. Wait a moment, then try again or resend a new code.";
    }
    return raw;
  }

  async function handleVerify(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const trimmedEmail = email.trim();
    const token = code.trim().replace(/\s+/g, "");
    if (!trimmedEmail) {
      setError("Enter the email address you registered with.");
      return;
    }
    if (!token) {
      setError("Enter the confirmation code from your email.");
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError("Sign-in is not configured for this deployment.");
      return;
    }

    setBusy(true);
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: trimmedEmail,
        token,
        type: "signup",
      });
      if (verifyError) {
        setError(friendlyAuthError(verifyError.message));
        return;
      }
      if (data.session) {
        router.replace(nextPath);
        router.refresh();
        return;
      }
      setMessage("Email confirmed. Sign in to continue.");
      router.replace(`/login?confirmed=1&next=${encodeURIComponent(nextPath)}`);
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Enter your email address first.");
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    setResending(true);
    setError(null);
    setMessage(null);
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: trimmedEmail,
        options: { emailRedirectTo: callbackUrl(nextPath) },
      });
      if (resendError) {
        setError(friendlyAuthError(resendError.message));
        return;
      }
      setMessage("A new confirmation code was sent. Use the newest email you received.");
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden nv-bg p-4 text-zinc-100">
      <div
        aria-hidden
        className="nv-drift pointer-events-none absolute -top-32 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-indigo-600/20 blur-3xl"
      />
      <div
        aria-hidden
        className="nv-float pointer-events-none absolute -bottom-40 right-0 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl"
      />

      <div className="nv-page-enter relative grid w-full max-w-4xl gap-6 md:grid-cols-[1.05fr_1fr]">
        <section className="hidden flex-col justify-between overflow-hidden rounded-2xl border border-indigo-500/20 bg-zinc-950/70 shadow-2xl shadow-indigo-950/20 md:flex">
          <div className="p-7 pb-0">
            <div className="flex items-center gap-2.5">
              <div className="nv-logo-glow flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-violet-700 to-violet-900 text-sm font-bold text-white">
                N
              </div>
              <div>
                <div className="text-sm font-semibold tracking-wider">NIVORA</div>
                <div className="text-xs text-zinc-500">Personal Operating System</div>
              </div>
            </div>

            <h1 className="nv-title-gradient mt-8 text-2xl font-semibold leading-tight tracking-tight">
              One quick step, then your workspace is ready.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              Confirm your email to keep your tasks, calendar, notes and NOVA history
              private to your account.
            </p>
          </div>

          <div className="relative mt-6 px-7">
            <div className="overflow-hidden rounded-xl border border-zinc-800/80">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="https://images.unsplash.com/photo-1484480974693-6ca0a78fb36b?auto=format&fit=crop&w=1200&q=80"
                alt="A calm planning workspace with a checklist and notebook"
                className="h-56 w-full object-cover opacity-80"
                loading="lazy"
              />
              <div className="absolute inset-x-7 bottom-0 h-24 rounded-b-xl bg-gradient-to-t from-zinc-950 via-zinc-950/40 to-transparent" />
            </div>
          </div>

          <div className="flex items-center gap-2 p-7 pt-5 text-xs text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Your account is protected by Supabase Auth and row-level security.
          </div>
        </section>

        <Card className="w-full space-y-5 border-indigo-500/20 p-6">
          <div className="flex items-center gap-2.5 md:hidden">
            <div className="nv-logo-glow flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 via-violet-700 to-violet-900 text-xs font-bold text-white">
              N
            </div>
            <div className="text-sm font-semibold tracking-wider">NIVORA</div>
          </div>

          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/20 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-200">
              <MailCheck className="h-3.5 w-3.5" />
              Confirm your email
            </div>
            <h2 className="mt-3 text-lg font-semibold tracking-tight text-zinc-100">
              Enter your confirmation code
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              We sent a confirmation code to your inbox. Enter it below to finish creating your
              account. If your email includes a link instead, you can use that too.
            </p>
          </div>

          {!supabaseAvailable ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
              Sign-in is not configured for this deployment.
            </div>
          ) : (
            <form onSubmit={handleVerify} className="space-y-3">
              <label className="block space-y-1 text-xs text-zinc-400">
                Email address
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              <label className="block space-y-1 text-xs text-zinc-400">
                Verification code
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="Enter the confirmation code from your email"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm tracking-[0.2em] text-zinc-100 placeholder:tracking-normal placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs leading-relaxed text-rose-200"
                >
                  {error}
                </div>
              )}
              {message && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs leading-relaxed text-emerald-200"
                >
                  {message}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Verifying..." : "Verify and continue"}
                {!busy && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>
          )}

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={resendCode}
              disabled={resending || !supabaseAvailable}
              className="inline-flex items-center gap-1.5 text-zinc-400 transition-colors hover:text-indigo-300 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
              {resending ? "Sending..." : "Resend code"}
            </button>
            <span className="text-zinc-700">|</span>
            <Link
              href={`/login?mode=signup&next=${encodeURIComponent(nextPath)}`}
              className="inline-flex items-center gap-1.5 text-zinc-400 transition-colors hover:text-indigo-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Use a different email
            </Link>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-xs leading-relaxed text-zinc-500">
            <div className="flex items-center gap-1.5 font-medium text-zinc-300">
              <KeyRound className="h-3.5 w-3.5 text-indigo-300" />
              Didn&apos;t get a code?
            </div>
            <p className="mt-1">
              Check spam, then resend. If your Supabase email template uses a
              confirmation link, opening that link will also confirm your account.
            </p>
          </div>
        </Card>
      </div>
    </main>
  );
}
