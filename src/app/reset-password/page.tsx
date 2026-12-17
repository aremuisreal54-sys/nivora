"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, ShieldCheck } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function ResetPasswordPage() {
  const router = useRouter();
  const supabaseAvailable = isSupabaseConfigured();
  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setChecking(false);
      return;
    }
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setHasSession(Boolean(data.session));
      })
      .catch(() => {
        if (active) setHasSession(false);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Those passwords don't match.");
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError("Supabase is not configured.");
      return;
    }

    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }
      setMessage("Password updated. Taking you to your workspace...");
      router.replace("/");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden nv-bg p-4 text-zinc-100">
      <div
        aria-hidden
        className="nv-drift pointer-events-none absolute -top-32 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-indigo-600/20 blur-3xl"
      />
      <div className="nv-page-enter relative w-full max-w-md">
        <Card className="space-y-5 border-indigo-500/20 p-6">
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

          <div className="overflow-hidden rounded-xl border border-zinc-800/80">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=1200&q=80"
              alt="A bright, organised desk workspace"
              className="h-32 w-full object-cover opacity-75"
              loading="lazy"
            />
          </div>

          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
              Choose a new password
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              Your reset link signed you in securely. Set a new password to
              continue.
            </p>
          </div>

          {!supabaseAvailable ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
              Supabase is not configured, so password resets are unavailable.
            </div>
          ) : checking ? (
            <p className="text-xs text-zinc-500">Checking your reset link...</p>
          ) : !hasSession ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-200">
                This reset link is invalid or has expired. Request a new one from
                the sign-in screen.
              </div>
              <Button
                type="button"
                className="w-full"
                onClick={() => router.replace("/login")}
              >
                Back to sign in
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <label className="block space-y-1 text-xs text-zinc-400">
                New password
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </label>
              <label className="block space-y-1 text-xs text-zinc-400">
                Confirm new password
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  placeholder="Repeat your password"
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
                >
                  {error}
                </div>
              )}
              {message && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
                >
                  {message}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Saving..." : "Save new password"}
                {!busy && <KeyRound className="h-4 w-4" />}
              </Button>
            </form>
          )}

          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Your password is encrypted by Supabase Auth.
          </div>
        </Card>
      </div>
    </main>
  );
}
