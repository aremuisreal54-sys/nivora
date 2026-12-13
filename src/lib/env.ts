export type SupabaseEnvState = "ok" | "missing" | "placeholder";

export interface SupabaseConfigStatus {
  configured: boolean;
  url: SupabaseEnvState;
  anonKey: SupabaseEnvState;
}

function classifySupabaseValue(
  value: string | undefined,
  placeholder: string
): SupabaseEnvState {
  const trimmed = value?.trim();
  if (!trimmed) return "missing";
  return trimmed.includes(placeholder) ? "placeholder" : "ok";
}

/**
 * Explains why Supabase auth may still be in demo mode, so the login screen
 * can point at the exact variable that needs attention.
 */
export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  const url = classifySupabaseValue(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    "your-project.supabase.co"
  );
  const anonKey = classifySupabaseValue(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    "your-anon-key"
  );
  return {
    configured: url === "ok" && anonKey === "ok",
    url,
    anonKey,
  };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfigStatus().configured;
}

/**
 * Local demo mode is an explicit opt-in: set NEXT_PUBLIC_DEMO_MODE=true.
 * It is never available in a production build, even if the flag leaks into the
 * environment, so a forgotten variable can never serve demo data to real users.
 */
export function isDemoModeEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  return process.env.NEXT_PUBLIC_DEMO_MODE?.trim().toLowerCase() === "true";
}

export function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key.includes("your-gemini-api-key")) {
    return null;
  }
  return key;
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey() !== null;
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
}

/** Per-request Gemini timeout so a stalled provider cannot hang a route. */
export function getGeminiTimeoutMs(): number {
  const parsed = Number.parseInt(process.env.GEMINI_REQUEST_TIMEOUT_MS ?? "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 45_000;
  return Math.min(Math.max(parsed, 5_000), 120_000);
}

export function isNovaAiConfigured(): boolean {
  return isGeminiConfigured();
}

function isRealValue(value: string | undefined): value is string {
  const trimmed = value?.trim();
  if (!trimmed) return false;
  return !trimmed.includes("your-");
}

export interface PushConfigStatus {
  configured: boolean;
  publicKey: string | null;
  privateKey: string | null;
  subject: string;
}

/**
 * Web push needs a matching VAPID key pair. The public key is also exposed to
 * the browser as NEXT_PUBLIC_VAPID_PUBLIC_KEY so it can create a subscription.
 */
export function getPushConfigStatus(): PushConfigStatus {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:reminders@nivora.app";
  return {
    configured: isRealValue(publicKey) && isRealValue(privateKey),
    publicKey: isRealValue(publicKey) ? publicKey : null,
    privateKey: isRealValue(privateKey) ? privateKey : null,
    subject,
  };
}

export interface ReminderEmailConfigStatus {
  configured: boolean;
  apiKey: string | null;
  from: string;
}

/** Email reminders are delivered through Resend when configured. */
export function getReminderEmailConfig(): ReminderEmailConfigStatus {
  const apiKey = process.env.RESEND_API_KEY;
  return {
    configured: isRealValue(apiKey),
    apiKey: isRealValue(apiKey) ? apiKey : null,
    from: process.env.REMINDER_EMAIL_FROM?.trim() || "NIVORA <reminders@nivora.app>",
  };
}

export interface GoogleCalendarConfigStatus {
  configured: boolean;
  clientId: string | null;
  clientSecret: string | null;
  redirectUri: string;
}

export function getGoogleCalendarConfig(): GoogleCalendarConfigStatus {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI?.trim() ||
    `${appUrl.replace(/\/$/, "")}/api/v1/integrations/gcal/callback`;

  return {
    configured: isRealValue(clientId) && isRealValue(clientSecret),
    clientId: isRealValue(clientId) ? clientId : null,
    clientSecret: isRealValue(clientSecret) ? clientSecret : null,
    redirectUri,
  };
}
