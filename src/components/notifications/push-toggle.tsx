"use client";

import React, { useEffect, useState } from "react";
import { BellRing, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";

type PushState =
  | "loading"
  | "unsupported"
  | "unconfigured"
  | "denied"
  | "ready"
  | "subscribed"
  | "working"
  | "error";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const output = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let index = 0; index < rawData.length; index += 1) {
    output[index] = rawData.charCodeAt(index);
  }
  return output;
}

function publicKey(): string | null {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  return key && !key.includes("your-") ? key : null;
}

export function PushToggle() {
  const [state, setState] = useState<PushState>("loading");

  useEffect(() => {
    let cancelled = false;
    async function inspect() {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        if (!cancelled) setState("unsupported");
        return;
      }
      if (!publicKey()) {
        if (!cancelled) setState("unconfigured");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setState("denied");
        return;
      }
      try {
        const registration = await navigator.serviceWorker.register("/sw.js");
        const subscription = await registration.pushManager.getSubscription();
        if (!cancelled) setState(subscription ? "subscribed" : "ready");
      } catch {
        if (!cancelled) setState("error");
      }
    }
    void inspect();
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    const key = publicKey();
    if (!key) {
      setState("unconfigured");
      return;
    }
    setState("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState("denied");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js");
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(key),
        }));
      const json = subscription.toJSON();
      const response = await fetch("/api/v1/notifications/push-subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          user_agent: navigator.userAgent,
        }),
      });
      if (!response.ok) throw new Error("Subscription save failed");
      setState("subscribed");
    } catch {
      setState("error");
    }
  }

  async function disable() {
    setState("working");
    try {
      const registration = await navigator.serviceWorker.getRegistration("/sw.js");
      const subscription = await registration?.pushManager.getSubscription();
      await subscription?.unsubscribe();
      setState("ready");
    } catch {
      setState("error");
    }
  }

  const message =
    state === "unsupported"
      ? "This browser does not support web push."
      : state === "unconfigured"
        ? "Add NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY to enable push."
        : state === "denied"
          ? "Notifications are blocked in your browser settings."
          : state === "subscribed"
            ? "Push reminders are active on this device."
            : state === "error"
              ? "Could not update push notifications. Check the console and VAPID keys."
              : "Get browser notifications when reminders become due.";

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-medium text-zinc-100">Web push reminders</p>
        <p className="text-xs text-zinc-400">{message}</p>
      </div>
      {state === "subscribed" ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={disable}
        >
          <BellOff className="h-3.5 w-3.5" /> Disable
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          onClick={enable}
          disabled={
            state === "loading" ||
            state === "working" ||
            state === "unsupported" ||
            state === "unconfigured" ||
            state === "denied"
          }
        >
          <BellRing className="h-3.5 w-3.5" /> Enable push
        </Button>
      )}
    </div>
  );
}
