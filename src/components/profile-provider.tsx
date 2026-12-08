"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { ProfileRecord } from "@/lib/demo-data";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface ProfileContextValue {
  profile: ProfileRecord | null;
  loading: boolean;
  refresh: () => Promise<ProfileRecord | null>;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

async function fetchProfile(): Promise<ProfileRecord | null> {
  try {
    const response = await fetch("/api/v1/profile", { cache: "no-store" });
    if (!response.ok) return null;
    const payload = await response.json();
    return payload?.ok ? (payload.data.profile as ProfileRecord) : null;
  } catch {
    return null;
  }
}

/**
 * If the profile endpoint is unavailable (for example, the database has not
 * been provisioned yet) the Supabase session still knows who is signed in.
 * Prefer a real name over the generic "there" greeting.
 */
async function profileFromSession(): Promise<ProfileRecord | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return null;

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const metadata = (user.user_metadata ?? {}) as {
      full_name?: string;
      avatar_url?: string;
      timezone?: string;
      role?: "student" | "teacher";
    };
    return {
      id: user.id,
      full_name: metadata.full_name ?? null,
      avatar_url: metadata.avatar_url ?? null,
      timezone: metadata.timezone ?? "UTC",
      email: user.email ?? null,
      onboarding_completed: false,
      role: metadata.role ?? "student",
    };
  } catch {
    return null;
  }
}

async function loadProfile(): Promise<ProfileRecord | null> {
  return (await fetchProfile()) ?? (await profileFromSession());
}

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const next = await loadProfile();
    setProfile(next);
    return next;
  }, []);

  useEffect(() => {
    let active = true;
    loadProfile()
      .then((next) => {
        if (active) setProfile(next);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <ProfileContext.Provider value={{ profile, loading, refresh }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile(): ProfileContextValue {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error("useProfile must be used within a ProfileProvider");
  }
  return context;
}
