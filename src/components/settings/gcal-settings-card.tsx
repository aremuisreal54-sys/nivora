"use client";

import React, { useEffect, useState } from "react";
import { RefreshCw, Smartphone, Unlink } from "lucide-react";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface GCalStatus {
  oauthConfigured: boolean;
  connected: boolean;
  accountEmail: string | null;
  targetCalendarId: string;
  syncEnabled: boolean;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  syncedItemsCount: number;
}

export function GCalSettingsCard() {
  const [status, setStatus] = useState<GCalStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function loadStatus() {
    const res = await fetch("/api/v1/integrations/gcal/status");
    const json = await res.json();
    if (json.ok) setStatus(json.data);
  }

  useEffect(() => {
    loadStatus();
  }, []);

  async function syncNow() {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/v1/integrations/gcal/sync", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? "Sync failed");
      }
      setNote(
        `Synced: ${json.data.pushed} events/tasks pushed, ${json.data.pulled} external events pulled.`
      );
      await loadStatus();
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Sync failed.");
    } finally {
      setBusy(false);
    }
  }

  async function changeTarget(mode: "primary" | "nivora") {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/v1/integrations/gcal/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target_mode: mode }),
      });
      const json = await res.json();
      if (json.ok) {
        setStatus(json.data);
        setNote("Target Google calendar updated. Click Sync Now to push items.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      await fetch("/api/v1/integrations/gcal/disconnect", { method: "POST" });
      setNote("Google Calendar disconnected.");
      await loadStatus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card id="google-calendar" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Google Calendar &amp; Phone Sync
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Automatically push every NIVORA task deadline, time-block, and event to your
            Google Calendar so it appears on your phone.
          </p>
        </div>

        <Badge
          className={
            status?.connected
              ? "border-emerald-500/30 text-emerald-300"
              : "border-zinc-700 text-zinc-400"
          }
        >
          {status?.connected ? `Connected · ${status.accountEmail}` : "Not Connected"}
        </Badge>
      </div>

      {status?.connected ? (
        <div className="space-y-3 border-t border-zinc-800 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5 text-zinc-400">
              <div>
                Target calendar:{" "}
                <span className="font-medium text-zinc-200">
                  {status.targetCalendarId === "primary"
                    ? "Primary (appears on phone by default)"
                    : "Dedicated NIVORA Calendar"}
                </span>
              </div>
              <div>
                Synced items: <span className="text-zinc-200">{status.syncedItemsCount}</span>
                {status.lastSyncedAt && (
                  <span>
                    {" "}
                    · Last synced{" "}
                    {new Date(status.lastSyncedAt).toLocaleString()}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={status.targetCalendarId === "primary" ? "primary" : "nivora"}
                onChange={(e) =>
                  changeTarget(e.target.value as "primary" | "nivora")
                }
                disabled={busy}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="primary">Primary (Phone Default)</option>
                <option value="nivora">Dedicated NIVORA Calendar</option>
              </select>

              <Button size="sm" onClick={syncNow} disabled={busy}>
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
                Sync Now
              </Button>

              <Button
                size="sm"
                variant="danger"
                onClick={disconnect}
                disabled={busy}
              >
                <Unlink className="h-3.5 w-3.5" />
                Disconnect
              </Button>
            </div>
          </div>
          {status.lastSyncError && (
            <p className="text-xs text-rose-400">Last error: {status.lastSyncError}</p>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-3">
          {status?.oauthConfigured ? (
            <>
              <span className="text-xs text-zinc-400">
                Sign in with Google to sync tasks and events to your phone.
              </span>
              <a
                href="/api/v1/integrations/gcal/connect"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Smartphone className="h-3.5 w-3.5" />
                Connect Google Calendar
              </a>
            </>
          ) : (
            <div className="text-xs text-zinc-400">
              To enable Google Calendar sync, add{" "}
              <code className="text-zinc-200">GOOGLE_CLIENT_ID</code> and{" "}
              <code className="text-zinc-200">GOOGLE_CLIENT_SECRET</code> in{" "}
              <code className="text-zinc-200">.env.local</code> with redirect URI{" "}
              <code className="text-zinc-200">/api/v1/integrations/gcal/callback</code>.
            </div>
          )}
        </div>
      )}

      {note && <p className="text-xs text-indigo-300">{note}</p>}
    </Card>
  );
}
