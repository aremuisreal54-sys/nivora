"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  CheckSquare,
  Eye,
  EyeOff,
  KeyRound,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isDemoModeEnabled, isSupabaseConfigured } from "@/lib/env";
import { safeNextPath } from "@/lib/user-display";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type Mode = "signin" | "signup";

const highlights = [
  {
    icon: CalendarClock,
    title: "One unified calendar",
    detail: "Classes, time blocks, deadlines, and events in a single view.",
  },
  {
    icon: CheckSquare,
    title: "Priorities that adapt",
    detail: "Tasks reschedule around what actually matters today.",
  },
  {
    icon: Sparkles,
    title: "NOVA at your side",
    detail: "Plan, capture, and undo with an assistant that asks first.",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const supabaseAvailable = isSupabaseConfigured();
  const demoEnabled = isDemoModeEnabled();

  const [mode, setMode] = useState<Mode>("signin");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"student" | "teacher">("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nextPath, setNextPath] = useState("/");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const target = safeNextPath(params.get("next"));
    setNextPath(target);
    if (params.get("mode") === "signup") setMode("signup");

    const urlError = params.get("error");
    if (urlError) setError(urlError);
    if (params.get("confirmed") === "1") {
      setMessage("Email confirmed. Sign in to continue.");
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active || !data.session) return;
        return supabase.auth.getUser().then(({ data: userData }) => {
          if (active && userData.user) router.replace(target);
        });
      })
      .catch(() => {
        // Stay on the login screen; the user can sign in manually.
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
    if (lower.includes("rate limit") || lower.includes("too many")) {
      return "Supabase's built-in email service is rate-limited right now. For local development, open Supabase Authentication > Providers > Email and turn off Confirm email, or configure custom SMTP. Then try again.";
    }
    if (
      lower.includes("already registered") ||
      lower.includes("already exists")
    ) {
      return "An account with that email already exists. Sign in instead, or confirm it with the code we sent.";
    }
    if (lower.includes("email not confirmed")) {
      return "Your email isn't confirmed yet. Enter the confirmation code from your inbox, or resend it.";
    }
    if (lower.includes("invalid login credentials")) {
      return "That email and password don't match. If you just signed up, confirm your email first.";
    }
    return raw;
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setMessage(null);
    setPendingEmail(null);
  }

  function verifyEmailHref(targetEmail: string) {
    return `/verify-email?email=${encodeURIComponent(targetEmail.trim())}&next=${encodeURIComponent(nextPath)}`;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (mode === "signup" && !fullName.trim()) {
      setError("Please enter your name so NOVA knows what to call you.");
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError(
        demoEnabled
          ? "Supabase is not configured. Continue in demo mode instead."
          : "Sign-in is not configured for this deployment."
      );
      return;
    }

    setBusy(true);
    try {
      if (mode === "signup") {
        const normalizedEmail = email.trim();
        const { data, error: authErr } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: { full_name: fullName.trim(), role },
            emailRedirectTo: callbackUrl(nextPath),
          },
        });
        if (authErr) {
          setError(friendlyAuthError(authErr.message));
          if (
            authErr.message.toLowerCase().includes("not confirmed") ||
            authErr.message.toLowerCase().includes("already registered")
          ) {
            setPendingEmail(normalizedEmail);
          }
          return;
        }
        if (data.session) {
          router.replace(nextPath);
          router.refresh();
        } else {
          router.push(verifyEmailHref(normalizedEmail));
        }
        return;
      }

      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) {
        setError(friendlyAuthError(authErr.message));
        if (authErr.message.toLowerCase().includes("not confirmed")) {
          setPendingEmail(email.trim());
        }
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

    async function resendConfirmation() {
    const targetEmail = (pendingEmail || email).trim();
    if (!targetEmail) {
      setError("Enter your email address first.");
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setResending(true);
    setError(null);
    setMessage(null);
    try {
      const { error: authErr } = await supabase.auth.resend({
        type: "signup",
        email: targetEmail,
        options: { emailRedirectTo: callbackUrl(nextPath) },
      });
      if (authErr) {
        setError(friendlyAuthError(authErr.message));
        return;
      }
      setMessage(
        "Confirmation email sent. Enter the confirmation code from the email, or open the confirmation link."
      );
    } finally {
      setResending(false);
    }
  }

  async function resetPassword() {
    setError(null);
    setMessage(null);
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const { error: authErr } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      { redirectTo: callbackUrl("/reset-password") }
    );
    if (authErr) {
      setError(friendlyAuthError(authErr.message));
      return;
    }
    setMessage("Password reset link sent. Check your inbox.");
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
                <div className="text-xs text-zinc-500">
                  Personal Operating System
                </div>
              </div>
            </div>

            <h1 className="nv-title-gradient mt-8 text-2xl font-semibold leading-tight tracking-tight">
              Run your day from one calm, intelligent place.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              NIVORA unifies academics, projects, tasks, and calendar time so
              NOVA can help you decide what comes next.
            </p>

            <ul className="nv-stagger-children mt-7 space-y-4">
              {highlights.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.title} className="flex gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-300">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-zinc-200">
                        {item.title}
                      </div>
                      <div className="text-xs leading-relaxed text-zinc-500">
                        {item.detail}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="relative mt-6 px-7">
            <div className="overflow-hidden rounded-xl border border-zinc-800/80">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="https://images.unsplash.com/photo-1506784983877-45594efa4cbe?auto=format&fit=crop&w=1200&q=80"
                alt="A planner and calendar used to organise a busy week"
                className="h-52 w-full object-cover opacity-80"
                loading="lazy"
              />
              <div className="pointer-events-none absolute inset-x-7 bottom-0 h-24 rounded-b-xl bg-gradient-to-t from-zinc-950 via-zinc-950/40 to-transparent" />
            </div>
          </div>

          <div className="mt-2 flex items-center gap-2 p-7 pt-4 text-xs text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Your data stays scoped to your account with row-level security.
          </div>
        </section>

        <Card className="w-full space-y-5 border-indigo-500/20 p-6">
          <div className="flex items-center gap-2.5 md:hidden">
            <div className="nv-logo-glow flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 via-violet-700 to-violet-900 text-xs font-bold text-white">
              N
            </div>
            <div className="text-sm font-semibold tracking-wider">NIVORA</div>
          </div>

          <div className="overflow-hidden rounded-xl border border-zinc-800/80 md:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://images.unsplash.com/photo-1506784983877-45594efa4cbe?auto=format&fit=crop&w=900&q=80"
              alt="A planner and calendar used to organise a busy week"
              className="h-28 w-full object-cover opacity-75"
              loading="lazy"
            />
          </div>

          <div>
            <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
              {supabaseAvailable
                ? mode === "signin"
                  ? "Welcome back"
                  : "Create your account"
                : "Welcome to NIVORA"}
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              {supabaseAvailable
                ? mode === "signin"
                  ? "Sign in to pick up exactly where you left off."
                  : "Set up your personal operating system in a few seconds."
                : demoEnabled
                  ? "Supabase is not configured, so this workspace is running in demo mode."
                  : "Sign-in is unavailable until Supabase is configured for this deployment."}
            </p>
          </div>

          {supabaseAvailable ? (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
                {(
                  [
                    { value: "signin" as const, label: "Sign in" },
                    { value: "signup" as const, label: "Create account" },
                  ]
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => switchMode(option.value)}
                    className={`rounded-md px-2 py-1.5 text-xs font-medium transition-all duration-200 ${
                      mode === option.value
                        ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                    aria-pressed={mode === option.value}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                {mode === "signup" && (
                  <label className="block space-y-1 text-xs text-zinc-400">
                    Full name
                    <input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Morgan"
                      autoComplete="name"
                      required
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                    />
                  </label>
                )}

                {mode === "signup" && (
                  <label className="block space-y-1 text-xs text-zinc-400">
                    I am joining as
                    <select
                      value={role}
                      onChange={(e) =>
                        setRole(e.target.value as "student" | "teacher")
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="student">
                        Student - join groups and class rooms
                      </option>
                      <option value="teacher">
                        Teacher - host live classes and share materials
                      </option>
                    </select>
                  </label>
                )}

                <label className="block space-y-1 text-xs text-zinc-400">
                  Email
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1 text-xs text-zinc-400">
                  Password
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={mode === "signup" ? 8 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === "signup"
                          ? "At least 8 characters"
                          : "Your password"
                      }
                      autoComplete={
                        mode === "signup" ? "new-password" : "current-password"
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 pr-10 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      title={showPassword ? "Hide password" : "Show password"}
                      className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-zinc-500 hover:text-zinc-300"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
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
                {pendingEmail && (
                  <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-3 text-xs leading-relaxed text-indigo-200">
                    <div className="flex items-center gap-1.5 font-medium text-indigo-100">
                      <MailCheck className="h-3.5 w-3.5" />
                      Email confirmation needed
                    </div>
                    <p className="mt-1 text-indigo-200/80">
                      We sent a confirmation code to{" "}
                      <span className="font-medium text-indigo-100">
                        {pendingEmail}
                      </span>
                      . Enter it to finish signing in.
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Link
                        href={verifyEmailHref(pendingEmail)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-indigo-400/30 bg-indigo-500/10 px-2 py-1 font-medium text-indigo-100 transition-colors hover:bg-indigo-500/20"
                      >
                        <KeyRound className="h-3 w-3" />
                        Enter code
                      </Link>
                      <button
                        type="button"
                        onClick={resendConfirmation}
                        disabled={resending}
                        className="inline-flex items-center gap-1.5 rounded-md border border-indigo-400/30 bg-indigo-500/10 px-2 py-1 font-medium text-indigo-100 transition-colors hover:bg-indigo-500/20 disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${resending ? "animate-spin" : ""}`}
                        />
                        {resending ? "Sending..." : "Resend email"}
                      </button>
                    </div>
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={busy}>
                  {busy
                    ? "Please wait..."
                    : mode === "signin"
                      ? "Sign In"
                      : "Create Account"}
                  {!busy && <ArrowRight className="h-4 w-4" />}
                </Button>
              </form>

              {mode === "signin" && (
                <button
                  type="button"
                  onClick={resetPassword}
                  className="text-xs text-zinc-400 hover:text-indigo-300"
                >
                  Forgot your password?
                </button>
              )}

              <p className="text-xs leading-relaxed text-zinc-500">
                Confirmation email not arriving? Check spam, then use &quot;Enter code&quot; to verify with the 6-digit code or resend it.
                If you run this project yourself, configure custom SMTP in Supabase so confirmation emails deliver reliably.
              </p>
            </>
          ) : (
            <div className="space-y-3">
              {demoEnabled ? (
                <>
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
                    <div className="font-medium">Demo mode is active</div>
                    <p className="mt-1 text-amber-200/80">
                      No real account service is connected, so accounts are
                      disabled and your data stays temporary.
                    </p>
                  </div>
                  <Button
                    type="button"
                    className="w-full"
                    onClick={() => router.push(nextPath)}
                  >
                    Continue to demo workspace
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </>
              ) : (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs leading-relaxed text-red-200">
                  <div className="font-medium">Setup required</div>
                  <p className="mt-1 text-red-200/80">
                    Add real Supabase credentials to this deployment before
                    signing in. Demo mode is disabled here.
                  </p>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}

