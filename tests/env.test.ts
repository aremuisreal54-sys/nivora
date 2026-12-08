import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getPushConfigStatus,
  getReminderEmailConfig,
  getSupabaseConfigStatus,
  isSupabaseConfigured,
} from "@/lib/env";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("supabase configuration status", () => {
  it("reports the starter placeholders", () => {
    vi.stubEnv(
      "NEXT_PUBLIC_SUPABASE_URL",
      "https://your-project.supabase.co"
    );
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "your-anon-key");

    expect(getSupabaseConfigStatus()).toEqual({
      configured: false,
      url: "placeholder",
      anonKey: "placeholder",
    });
    expect(isSupabaseConfigured()).toBe(false);
  });

  it("reports missing values", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");

    expect(getSupabaseConfigStatus()).toEqual({
      configured: false,
      url: "missing",
      anonKey: "missing",
    });
  });

  it("treats a real URL and key as configured", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcxyz.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "eyJhbGciOiJIUzI1NiJ9.test");

    expect(getSupabaseConfigStatus()).toEqual({
      configured: true,
      url: "ok",
      anonKey: "ok",
    });
    expect(isSupabaseConfigured()).toBe(true);
  });

  it("stays unconfigured when only one value is real", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcxyz.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "your-anon-key");

    expect(getSupabaseConfigStatus()).toEqual({
      configured: false,
      url: "ok",
      anonKey: "placeholder",
    });
  });

  it("ignores surrounding whitespace", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "  https://abcxyz.supabase.co  ");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "  eyJhbGciOiJIUzI1NiJ9.test  ");

    expect(isSupabaseConfigured()).toBe(true);
  });
});

describe("reminder delivery configuration", () => {
  it("requires a real VAPID key pair for web push", () => {
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "your-vapid-public-key");
    vi.stubEnv("VAPID_PRIVATE_KEY", "your-vapid-private-key");
    expect(getPushConfigStatus().configured).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "BPublicKeyValue");
    vi.stubEnv("VAPID_PRIVATE_KEY", "PrivateKeyValue");
    const status = getPushConfigStatus();
    expect(status.configured).toBe(true);
    expect(status.publicKey).toBe("BPublicKeyValue");
    expect(status.privateKey).toBe("PrivateKeyValue");
  });

  it("uses a Resend key for email reminders", () => {
    vi.stubEnv("RESEND_API_KEY", "your-resend-key");
    expect(getReminderEmailConfig().configured).toBe(false);

    vi.stubEnv("RESEND_API_KEY", "re_live_123");
    expect(getReminderEmailConfig().configured).toBe(true);
    expect(getReminderEmailConfig().apiKey).toBe("re_live_123");
  });
});
