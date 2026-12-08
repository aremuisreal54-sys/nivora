import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDatabaseUnavailable } from "@/lib/supabase/errors";
import { demoProfile, type ProfileRecord } from "@/lib/demo-data";

export const updateProfileSchema = z
  .object({
    full_name: z.string().trim().min(1, "Name is required").max(120),
    avatar_url: z.string().url().max(2048).nullable().optional(),
    timezone: z.string().min(1).max(64).optional(),
    role: z.enum(["student", "teacher"]).optional(),
    onboarding_completed: z.boolean().optional(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one profile field to update",
  });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export async function getUserProfile(userId: string): Promise<ProfileRecord> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { ...demoProfile, id: userId };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const metadata = (user?.user_metadata ?? {}) as {
    full_name?: string;
    avatar_url?: string;
    timezone?: string;
    role?: "student" | "teacher";
  };

  // Sign-in succeeds before migrations run. Use the auth session so the
  // greeting and account chips still show the real person.
  const fromAuthSession = (): ProfileRecord => ({
    id: userId,
    full_name: metadata.full_name ?? null,
    avatar_url: metadata.avatar_url ?? null,
    timezone: metadata.timezone ?? "UTC",
    email: user?.email ?? null,
    onboarding_completed: false,
    role: metadata.role ?? "student",
  });

  const baseSelect = "id, full_name, avatar_url, timezone, onboarding_completed";
  let { data, error } = await supabase
    .from("profiles")
    .select(`${baseSelect}, role`)
    .eq("id", userId)
    .maybeSingle();

  // Community migration 0005 owns the role column. Keep the rest of the app
  // working if it has not been applied yet.
  if (error?.code === "42703") {
    const fallback = await supabase
      .from("profiles")
      .select(baseSelect)
      .eq("id", userId)
      .maybeSingle();
    data = fallback.data as typeof data;
    error = fallback.error;
  }
  if (error) {
    if (isDatabaseUnavailable(error)) return fromAuthSession();
    throw new Error(error.message);
  }

  if (!data) {
    // The handle_new_user trigger may not be installed yet; the session still
    // carries everything the UI needs.
    return fromAuthSession();
  }

  return {
    id: userId,
    full_name: data?.full_name ?? metadata.full_name ?? null,
    avatar_url: data?.avatar_url ?? metadata.avatar_url ?? null,
    timezone: data?.timezone ?? "UTC",
    email: user?.email ?? null,
    onboarding_completed: Boolean(data?.onboarding_completed),
    role:
      (((data as { role?: string } | null)?.role ??
        metadata.role) as "student" | "teacher") ?? "student",
  };
}

export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<ProfileRecord> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    Object.assign(demoProfile, input, { id: userId });
    return { ...demoProfile, id: userId };
  }

  const { error } = await supabase
    .from("profiles")
    .upsert({ id: userId, ...input }, { onConflict: "id" });
  if (error) {
    // Allow profile edits before migration 0005 adds the community role.
    if (error.code === "42703" && "role" in input) {
      const withoutRole: UpdateProfileInput = { ...input };
      delete withoutRole.role;
      const fallback = await supabase
        .from("profiles")
        .upsert({ id: userId, ...withoutRole }, { onConflict: "id" });
      if (fallback.error) throw new Error(fallback.error.message);
      return getUserProfile(userId);
    }
    throw new Error(error.message);
  }

  return getUserProfile(userId);
}
