import { createSupabaseServerClient } from "@/lib/supabase/server";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { getGoogleCalendarConfig } from "@/lib/env";
import { log } from "@/lib/logger";
import { demoEvents, demoTasks, type EventRecord } from "@/lib/demo-data";
import { getUserPreferences } from "@/modules/preferences/service";
import {
  deleteGoogleCalendarEvent,
  ensureNivoraCalendar,
  listGoogleCalendarEvents,
  refreshGoogleAccessToken,
  upsertGoogleCalendarEvent,
} from "./client";
import { mapEventToGooglePayload, mapTaskToGooglePayload } from "./mapper";

export interface GCalConnectionStatus {
  oauthConfigured: boolean;
  connected: boolean;
  accountEmail: string | null;
  targetCalendarId: string;
  syncEnabled: boolean;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  syncedItemsCount: number;
}

export interface GCalSyncSummary {
  pushed: number;
  deleted: number;
  pulled: number;
  targetCalendarId: string;
  syncedAt: string;
}

interface StoredConnection {
  id: string;
  user_id: string;
  account_email: string;
  encrypted_access_token: string;
  encrypted_refresh_token: string;
  token_expires_at: string | null;
  sync_enabled: boolean;
  target_calendar_id: string;
  sync_token: string | null;
  last_synced_at: string | null;
  last_sync_error: string | null;
}

interface StoredSyncRecord {
  id: string;
  connection_id: string;
  local_entity_type: "event" | "task" | "class_session" | "exam";
  local_entity_id: string;
  external_calendar_id: string;
  external_event_id: string;
  etag: string | null;
}

// Local demo store when Supabase is not configured.
let demoConnection: StoredConnection | null = null;
const demoSyncRecords: StoredSyncRecord[] = [];

async function getActiveConnection(userId: string): Promise<StoredConnection | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return demoConnection?.user_id === userId ? demoConnection : null;
  }

  const { data, error } = await supabase
    .from("calendar_connections")
    .select(
      "id, user_id, account_email, encrypted_access_token, encrypted_refresh_token, token_expires_at, sync_enabled, target_calendar_id, sync_token, last_synced_at, last_sync_error"
    )
    .eq("user_id", userId)
    .eq("provider", "google")
    .maybeSingle();

  if (error) throw new Error(error.message);
  return (data as StoredConnection | null) ?? null;
}

export async function getGCalStatus(userId: string): Promise<GCalConnectionStatus> {
  const oauthConfigured = getGoogleCalendarConfig().configured;
  const conn = await getActiveConnection(userId);
  if (!conn) {
    return {
      oauthConfigured,
      connected: false,
      accountEmail: null,
      targetCalendarId: "primary",
      syncEnabled: false,
      lastSyncedAt: null,
      lastSyncError: null,
      syncedItemsCount: 0,
    };
  }

  const supabase = await createSupabaseServerClient();
  let syncedItemsCount = 0;
  if (!supabase) {
    syncedItemsCount = demoSyncRecords.filter((r) => r.connection_id === conn.id).length;
  } else {
    const { count } = await supabase
      .from("calendar_sync_records")
      .select("id", { count: "exact", head: true })
      .eq("connection_id", conn.id);
    syncedItemsCount = count ?? 0;
  }

  return {
    oauthConfigured,
    connected: true,
    accountEmail: conn.account_email,
    targetCalendarId: conn.target_calendar_id || "primary",
    syncEnabled: conn.sync_enabled,
    lastSyncedAt: conn.last_synced_at,
    lastSyncError: conn.last_sync_error,
    syncedItemsCount,
  };
}

export async function saveGCalConnection(
  userId: string,
  input: {
    email: string;
    accessToken: string;
    refreshToken: string;
    expiresInSeconds: number;
  }
): Promise<void> {
  const encryptedAccess = encryptSecret(input.accessToken);
  const encryptedRefresh = encryptSecret(input.refreshToken);
  const expiresAt = new Date(Date.now() + input.expiresInSeconds * 1000).toISOString();

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    demoConnection = {
      id: "gcal-demo-conn",
      user_id: userId,
      account_email: input.email,
      encrypted_access_token: encryptedAccess,
      encrypted_refresh_token: encryptedRefresh,
      token_expires_at: expiresAt,
      sync_enabled: true,
      target_calendar_id: "primary",
      sync_token: null,
      last_synced_at: null,
      last_sync_error: null,
    };
    return;
  }

  const { error } = await supabase.from("calendar_connections").upsert(
    {
      user_id: userId,
      provider: "google",
      account_email: input.email,
      encrypted_access_token: encryptedAccess,
      encrypted_refresh_token: encryptedRefresh,
      token_expires_at: expiresAt,
      sync_enabled: true,
      target_calendar_id: "primary",
      last_sync_error: null,
    },
    { onConflict: "user_id,provider,account_email" }
  );

  if (error) throw new Error(error.message);
}

export async function updateGCalSettings(
  userId: string,
  input: { sync_enabled?: boolean; target_mode?: "primary" | "nivora" }
): Promise<GCalConnectionStatus> {
  const conn = await getActiveConnection(userId);
  if (!conn) throw new Error("Google Calendar is not connected.");

  let nextTargetId = conn.target_calendar_id;
  if (input.target_mode === "primary") {
    nextTargetId = "primary";
  } else if (input.target_mode === "nivora") {
    const accessToken = await getValidAccessToken(conn);
    nextTargetId = await ensureNivoraCalendar(accessToken);
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    if (demoConnection) {
      if (typeof input.sync_enabled === "boolean") {
        demoConnection.sync_enabled = input.sync_enabled;
      }
      demoConnection.target_calendar_id = nextTargetId;
    }
  } else {
    const { error } = await supabase
      .from("calendar_connections")
      .update({
        ...(typeof input.sync_enabled === "boolean"
          ? { sync_enabled: input.sync_enabled }
          : {}),
        target_calendar_id: nextTargetId,
      })
      .eq("id", conn.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  }

  return getGCalStatus(userId);
}

export async function disconnectGCal(userId: string): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    if (demoConnection?.user_id === userId) {
      demoConnection = null;
      demoSyncRecords.length = 0;
    }
    return;
  }

  const { error } = await supabase
    .from("calendar_connections")
    .delete()
    .eq("user_id", userId)
    .eq("provider", "google");

  if (error) throw new Error(error.message);
}

async function getValidAccessToken(conn: StoredConnection): Promise<string> {
  const expiresMs = conn.token_expires_at ? new Date(conn.token_expires_at).getTime() : 0;
  const currentAccess = decryptSecret(conn.encrypted_access_token);
  if (expiresMs > Date.now() + 60000) {
    return currentAccess;
  }

  const refreshToken = decryptSecret(conn.encrypted_refresh_token);
  const refreshed = await refreshGoogleAccessToken(refreshToken);
  const nextEncrypted = encryptSecret(refreshed.access_token);
  const nextExpires = new Date(Date.now() + refreshed.expires_in * 1000).toISOString();

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    if (demoConnection && demoConnection.id === conn.id) {
      demoConnection.encrypted_access_token = nextEncrypted;
      demoConnection.token_expires_at = nextExpires;
    }
  } else {
    await supabase
      .from("calendar_connections")
      .update({
        encrypted_access_token: nextEncrypted,
        token_expires_at: nextExpires,
      })
      .eq("id", conn.id);
  }

  return refreshed.access_token;
}

/**
 * Performs two-way synchronization between NIVORA and Google Calendar:
 * 1. Pushes all NIVORA events, time blocks, and tasks (with due dates) to the
 *    user's connected Google Calendar (`primary` by default, so they appear on
 *    the user's phone automatically).
 * 2. Cleans up Google events whose local NIVORA event/task was deleted.
 * 3. Pulls external Google Calendar events into NIVORA (`gcal_external`).
 */
export async function syncCalendarWithGoogle(userId: string): Promise<GCalSyncSummary> {
  const conn = await getActiveConnection(userId);
  if (!conn) {
    throw new Error("Google Calendar is not connected.");
  }
  if (!conn.sync_enabled) {
    throw new Error("Google Calendar sync is paused.");
  }

  const supabase = await createSupabaseServerClient();
  const preferences = await getUserPreferences(userId);
  const accessToken = await getValidAccessToken(conn);
  const targetCalendarId = conn.target_calendar_id || "primary";

  try {
    // Load local events, tasks, and existing sync records.
    let localEvents: EventRecord[] = [];
    let localTasks = demoTasks;
    let existingRecords: StoredSyncRecord[] = [];

    if (!supabase) {
      localEvents = demoEvents.filter((e) => e.source_type !== "gcal_external");
      localTasks = demoTasks;
      existingRecords = demoSyncRecords.filter((r) => r.connection_id === conn.id);
    } else {
      const [evRes, taskRes, syncRes] = await Promise.all([
        supabase
          .from("events")
          .select("*")
          .eq("user_id", userId)
          .neq("source_type", "gcal_external"),
        supabase
          .from("tasks")
          .select("id, title, description, status, priority, due_at, estimated_minutes")
          .eq("user_id", userId)
          .is("archived_at", null),
        supabase
          .from("calendar_sync_records")
          .select("*")
          .eq("connection_id", conn.id),
      ]);
      if (evRes.error) throw new Error(evRes.error.message);
      if (taskRes.error) throw new Error(taskRes.error.message);
      if (syncRes.error) throw new Error(syncRes.error.message);
      localEvents = (evRes.data ?? []) as EventRecord[];
      localTasks = (taskRes.data ?? []) as typeof demoTasks;
      existingRecords = (syncRes.data ?? []) as StoredSyncRecord[];
    }

    const recordMap = new Map<string, StoredSyncRecord>();
    for (const rec of existingRecords) {
      recordMap.set(`${rec.local_entity_type}:${rec.local_entity_id}`, rec);
    }

    let pushed = 0;
    let deleted = 0;
    const seenKeys = new Set<string>();

    // 1. Push Events & Time-Blocks
    for (const event of localEvents) {
      const key = `event:${event.id}`;
      seenKeys.add(key);
      const existing = recordMap.get(key);
      const payload = mapEventToGooglePayload(event, preferences.timezone);
      const remote = await upsertGoogleCalendarEvent(
        accessToken,
        targetCalendarId,
        existing?.external_event_id ?? null,
        payload
      );
      await saveSyncRecord(supabase, userId, conn.id, {
        local_entity_type: "event",
        local_entity_id: event.id,
        external_calendar_id: targetCalendarId,
        external_event_id: remote.id,
        etag: remote.etag ?? null,
      });
      pushed += 1;
    }

    // 2. Push Tasks with Deadlines (`due_at`) so every task on app calendar shows on phone
    for (const task of localTasks) {
      const payload = mapTaskToGooglePayload(task, preferences.timezone);
      if (!payload) continue;
      const key = `task:${task.id}`;
      seenKeys.add(key);
      const existing = recordMap.get(key);
      const remote = await upsertGoogleCalendarEvent(
        accessToken,
        targetCalendarId,
        existing?.external_event_id ?? null,
        payload
      );
      await saveSyncRecord(supabase, userId, conn.id, {
        local_entity_type: "task",
        local_entity_id: task.id,
        external_calendar_id: targetCalendarId,
        external_event_id: remote.id,
        etag: remote.etag ?? null,
      });
      pushed += 1;
    }

    // 3. Delete remote Google events for removed/cancelled local items
    for (const rec of existingRecords) {
      if (rec.local_entity_type !== "event" && rec.local_entity_type !== "task") {
        continue;
      }
      const key = `${rec.local_entity_type}:${rec.local_entity_id}`;
      if (seenKeys.has(key)) continue;
      await deleteGoogleCalendarEvent(
        accessToken,
        rec.external_calendar_id,
        rec.external_event_id
      );
      await deleteSyncRecord(supabase, rec.id);
      deleted += 1;
    }

    // 4. Pull external events from Google Calendar into NIVORA
    const now = Date.now();
    const timeMin = new Date(now - 7 * 86400000).toISOString();
    const timeMax = new Date(now + 45 * 86400000).toISOString();
    const remoteList = await listGoogleCalendarEvents(accessToken, targetCalendarId, {
      timeMin,
      timeMax,
      syncToken: conn.sync_token,
    });

    let pulled = 0;
    for (const remoteEv of remoteList.items) {
      if (remoteEv.extendedProperties?.private?.nivoraId) continue; // Skip NIVORA's own pushed events
      if (remoteEv.status === "cancelled") continue;

      const startIso = remoteEv.start?.dateTime ?? (remoteEv.start?.date ? `${remoteEv.start.date}T09:00:00.000Z` : null);
      const endIso = remoteEv.end?.dateTime ?? (remoteEv.end?.date ? `${remoteEv.end.date}T10:00:00.000Z` : null);
      if (!startIso || !endIso) continue;
      if (new Date(endIso).getTime() <= new Date(startIso).getTime()) continue;

      await upsertExternalGoogleEvent(supabase, userId, {
        externalId: remoteEv.id,
        title: remoteEv.summary || "Google Calendar Event",
        description: remoteEv.description ?? null,
        location: remoteEv.location ?? null,
        start_at: new Date(startIso).toISOString(),
        end_at: new Date(endIso).toISOString(),
      });
      pulled += 1;
    }

    const syncedAt = new Date().toISOString();
    if (!supabase) {
      if (demoConnection && demoConnection.id === conn.id) {
        demoConnection.last_synced_at = syncedAt;
        demoConnection.last_sync_error = null;
        demoConnection.sync_token = remoteList.nextSyncToken ?? conn.sync_token;
      }
    } else {
      await supabase
        .from("calendar_connections")
        .update({
          last_synced_at: syncedAt,
          last_sync_error: null,
          ...(remoteList.nextSyncToken ? { sync_token: remoteList.nextSyncToken } : {}),
        })
        .eq("id", conn.id);
    }

    log("info", "gcal.sync_completed", { userId, pushed, deleted, pulled });
    return { pushed, deleted, pulled, targetCalendarId, syncedAt };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown Google Calendar sync error";
    if (!supabase) {
      if (demoConnection && demoConnection.id === conn.id) {
        demoConnection.last_sync_error = message;
      }
    } else {
      await supabase
        .from("calendar_connections")
        .update({ last_sync_error: message })
        .eq("id", conn.id);
    }
    log("error", "gcal.sync_failed", { userId, error: message });
    throw err;
  }
}

async function saveSyncRecord(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  connectionId: string,
  record: Omit<StoredSyncRecord, "id" | "connection_id">
) {
  if (!supabase) {
    const existing = demoSyncRecords.find(
      (r) =>
        r.connection_id === connectionId &&
        r.local_entity_type === record.local_entity_type &&
        r.local_entity_id === record.local_entity_id
    );
    if (existing) {
      Object.assign(existing, record);
    } else {
      demoSyncRecords.push({
        id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        connection_id: connectionId,
        ...record,
      });
    }
    return;
  }

  const { error } = await supabase.from("calendar_sync_records").upsert(
    {
      user_id: userId,
      connection_id: connectionId,
      ...record,
      sync_status: "synced",
      last_synced_at: new Date().toISOString(),
    },
    { onConflict: "connection_id,local_entity_type,local_entity_id" }
  );
  if (error) throw new Error(error.message);
}

async function deleteSyncRecord(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  recordId: string
) {
  if (!supabase) {
    const idx = demoSyncRecords.findIndex((r) => r.id === recordId);
    if (idx !== -1) demoSyncRecords.splice(idx, 1);
    return;
  }
  await supabase.from("calendar_sync_records").delete().eq("id", recordId);
}

async function upsertExternalGoogleEvent(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  ev: {
    externalId: string;
    title: string;
    description: string | null;
    location: string | null;
    start_at: string;
    end_at: string;
  }
) {
  const marker = `[gcal:${ev.externalId}]`;
  const description = ev.description ? `${ev.description}\n${marker}` : marker;

  if (!supabase) {
    const existing = demoEvents.find(
      (e) => e.source_type === "gcal_external" && e.description?.includes(marker)
    );
    if (existing) {
      existing.title = ev.title;
      existing.location = ev.location;
      existing.start_at = ev.start_at;
      existing.end_at = ev.end_at;
    } else {
      demoEvents.push({
        id: `gcal-${ev.externalId}`,
        space_id: "space-personal",
        task_id: null,
        title: ev.title,
        description,
        category: "personal",
        start_at: ev.start_at,
        end_at: ev.end_at,
        location: ev.location,
        source_type: "gcal_external",
        is_busy: true,
      });
    }
    return;
  }

  const { data: existing } = await supabase
    .from("events")
    .select("id")
    .eq("user_id", userId)
    .eq("source_type", "gcal_external")
    .ilike("description", `%${marker}%`)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("events")
      .update({
        title: ev.title,
        description,
        location: ev.location,
        start_at: ev.start_at,
        end_at: ev.end_at,
      })
      .eq("id", existing.id);
  } else {
    await supabase.from("events").insert({
      user_id: userId,
      title: ev.title,
      description,
      category: "personal",
      start_at: ev.start_at,
      end_at: ev.end_at,
      location: ev.location,
      source_type: "gcal_external",
      is_busy: true,
    });
  }
}

/**
 * Non-blocking auto-sync hook called after task/event mutations so changes
 * propagate to the user's phone Google Calendar automatically when connected.
 */
export function triggerAutoGCalSync(userId: string): void {
  void (async () => {
    try {
      const conn = await getActiveConnection(userId);
      if (!conn || !conn.sync_enabled) return;
      await syncCalendarWithGoogle(userId);
    } catch (error) {
      log("warn", "gcal.auto_sync_skipped", {
        userId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  })();
}
