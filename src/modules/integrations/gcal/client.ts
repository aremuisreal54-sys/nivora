import { getGoogleCalendarConfig } from "@/lib/env";
import type { GoogleCalendarEventPayload } from "./mapper";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT = "https://www.googleapis.com/oauth2/v2/userinfo";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";

export interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  token_type: string;
  scope?: string;
}

export interface GoogleRemoteEvent {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  etag?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  extendedProperties?: {
    private?: Record<string, string>;
  };
}

export function buildGoogleAuthUrl(state: string): string {
  const cfg = getGoogleCalendarConfig();
  if (!cfg.clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured.");
  }

  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    scope: [
      "https://www.googleapis.com/auth/calendar",
      "https://www.googleapis.com/auth/userinfo.email",
    ].join(" "),
    state,
  });

  return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
}

export async function exchangeCodeForTokens(
  code: string
): Promise<GoogleTokenResponse> {
  const cfg = getGoogleCalendarConfig();
  if (!cfg.clientId || !cfg.clientSecret) {
    throw new Error("Google Calendar OAuth credentials are not configured.");
  }

  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google token exchange failed: ${errText}`);
  }

  return (await response.json()) as GoogleTokenResponse;
}

export async function refreshGoogleAccessToken(
  refreshToken: string
): Promise<GoogleTokenResponse> {
  const cfg = getGoogleCalendarConfig();
  if (!cfg.clientId || !cfg.clientSecret) {
    throw new Error("Google Calendar OAuth credentials are not configured.");
  }

  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      grant_type: "refresh_token",
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google token refresh failed: ${errText}`);
  }

  return (await response.json()) as GoogleTokenResponse;
}

export async function fetchGoogleUserEmail(accessToken: string): Promise<string> {
  const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error("Could not read Google account email.");
  }
  const data = (await response.json()) as { email?: string };
  if (!data.email) {
    throw new Error("Google account did not return an email address.");
  }
  return data.email;
}

export async function ensureNivoraCalendar(accessToken: string): Promise<string> {
  const listRes = await fetch(`${GOOGLE_CALENDAR_API}/users/me/calendarList`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (listRes.ok) {
    const listData = (await listRes.json()) as {
      items?: { id: string; summary?: string }[];
    };
    const existing = listData.items?.find((c) => c.summary === "NIVORA");
    if (existing) return existing.id;
  }

  const createRes = await fetch(`${GOOGLE_CALENDAR_API}/calendars`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      summary: "NIVORA",
      description: "Tasks, time blocks, and events synced from NIVORA.",
    }),
  });
  if (!createRes.ok) {
    return "primary";
  }
  const created = (await createRes.json()) as { id?: string };
  return created.id || "primary";
}

export async function upsertGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  externalEventId: string | null,
  payload: GoogleCalendarEventPayload
): Promise<{ id: string; etag?: string }> {
  const encodedCal = encodeURIComponent(calendarId);
  const url = externalEventId
    ? `${GOOGLE_CALENDAR_API}/calendars/${encodedCal}/events/${encodeURIComponent(externalEventId)}`
    : `${GOOGLE_CALENDAR_API}/calendars/${encodedCal}/events`;

  const response = await fetch(url, {
    method: externalEventId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  // If the remote event was deleted on the user's phone, recreate it cleanly.
  if (response.status === 404 && externalEventId) {
    return upsertGoogleCalendarEvent(accessToken, calendarId, null, payload);
  }

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google Calendar event upsert failed: ${errText}`);
  }

  const data = (await response.json()) as { id: string; etag?: string };
  return data;
}

export async function deleteGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  externalEventId: string
): Promise<void> {
  const encodedCal = encodeURIComponent(calendarId);
  const response = await fetch(
    `${GOOGLE_CALENDAR_API}/calendars/${encodedCal}/events/${encodeURIComponent(externalEventId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!response.ok && response.status !== 404 && response.status !== 410) {
    const errText = await response.text();
    throw new Error(`Google Calendar event delete failed: ${errText}`);
  }
}

export async function listGoogleCalendarEvents(
  accessToken: string,
  calendarId: string,
  options: { timeMin?: string; timeMax?: string; syncToken?: string | null }
): Promise<{ items: GoogleRemoteEvent[]; nextSyncToken?: string }> {
  const encodedCal = encodeURIComponent(calendarId);
  const params = new URLSearchParams({
    singleEvents: "true",
    maxResults: "250",
  });

  if (options.syncToken) {
    params.set("syncToken", options.syncToken);
  } else {
    if (options.timeMin) params.set("timeMin", options.timeMin);
    if (options.timeMax) params.set("timeMax", options.timeMax);
  }

  const response = await fetch(
    `${GOOGLE_CALENDAR_API}/calendars/${encodedCal}/events?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  // If syncToken expired (410 Gone), caller should retry with full window.
  if (response.status === 410 && options.syncToken) {
    return listGoogleCalendarEvents(accessToken, calendarId, {
      timeMin: options.timeMin,
      timeMax: options.timeMax,
      syncToken: null,
    });
  }

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google Calendar list events failed: ${errText}`);
  }

  const data = (await response.json()) as {
    items?: GoogleRemoteEvent[];
    nextSyncToken?: string;
  };
  return {
    items: data.items ?? [],
    nextSyncToken: data.nextSyncToken,
  };
}
