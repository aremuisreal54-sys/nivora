/** Helpers for turning an account name into friendly, human-facing text. */

export type GreetingPeriod = "morning" | "afternoon" | "evening";

export function greetingForHour(hour: number): string {
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  if (normalized < 12) return "Good morning";
  if (normalized < 18) return "Good afternoon";
  return "Good evening";
}

export function greetingPeriodForHour(hour: number): GreetingPeriod {
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  if (normalized < 12) return "morning";
  if (normalized < 18) return "afternoon";
  return "evening";
}

/** Time-aware greeting using the user's timezone when one is provided. */
export function timeOfDayGreeting(date: Date = new Date(), timeZone?: string): string {
  let hour = date.getHours();
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        hour12: false,
        timeZone,
      }).formatToParts(date);
      const value = parts.find((part) => part.type === "hour")?.value;
      if (value) hour = Number(value) % 24;
    } catch {
      // Invalid timezone: fall back to the runtime's local hour.
    }
  }
  return greetingForHour(hour);
}

export function firstName(fullName?: string | null): string | null {
  const trimmed = fullName?.trim();
  if (!trimmed) return null;
  return trimmed.split(/\s+/)[0];
}

/** Prefer the account's first name, then the email local-part, then a neutral fallback. */
export function displayName(
  fullName?: string | null,
  email?: string | null
): string {
  const first = firstName(fullName);
  if (first) return first;
  const localPart = email?.split("@")[0]?.trim();
  if (localPart) return localPart;
  return "there";
}

export function profileInitials(
  fullName?: string | null,
  email?: string | null
): string {
  const trimmed = fullName?.trim();
  if (trimmed) {
    const words = trimmed.split(/\s+/).filter(Boolean);
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  }
  const localPart = email?.split("@")[0]?.trim();
  if (localPart) return localPart.slice(0, 2).toUpperCase();
  return "N";
}

/**
 * Only allow same-origin, absolute paths as post-login redirects.
 *
 * Browsers normalize a backslash after the leading slash (`/\evil.com`) into a
 * protocol-relative URL, so reject backslashes and control characters too.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return "/";
  const value = next.trim();
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  if (value.includes("\\") || value.toLowerCase().includes("%5c")) return "/";
  if (/[\u0000-\u001f\u007f]/.test(value)) return "/";
  return value;
}
