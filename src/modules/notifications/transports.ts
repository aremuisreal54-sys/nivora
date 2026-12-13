import * as webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  demoPushSubscriptions,
  type PushSubscriptionRecord,
  type ReminderRecord,
} from "@/lib/demo-data";
import { getPushConfigStatus, getReminderEmailConfig } from "@/lib/env";
import { log } from "@/lib/logger";
import { getUserProfile } from "@/modules/profile/service";

export interface ReminderDeliveryResult {
  channel: ReminderRecord["channel"];
  delivered: boolean;
  skipped: string | null;
}

function linkForTarget(targetType: ReminderRecord["target_type"]): string {
  switch (targetType) {
    case "event":
      return "/calendar";
    case "task":
      return "/tasks";
    case "assignment":
    case "exam":
      return "/academics";
  }
}

function reminderCopy(reminder: ReminderRecord): {
  title: string;
  body: string;
  url: string;
} {
  const label =
    reminder.target_type.charAt(0).toUpperCase() + reminder.target_type.slice(1);
  return {
    title: "NIVORA reminder",
    body: `Your ${label.toLowerCase()} reminder is due now.`,
    url: linkForTarget(reminder.target_type),
  };
}

async function loadSubscriptions(
  userId: string,
  db?: SupabaseClient
): Promise<PushSubscriptionRecord[]> {
  const supabase = db ?? (await createSupabaseServerClient());
  if (!supabase) {
    return demoPushSubscriptions.filter((sub) => sub.user_id === userId);
  }
  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth_secret, user_agent")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return (data ?? []) as PushSubscriptionRecord[];
}

async function removeSubscription(
  userId: string,
  subscription: PushSubscriptionRecord,
  db?: SupabaseClient
): Promise<void> {
  const supabase = db ?? (await createSupabaseServerClient());
  if (!supabase) {
    const index = demoPushSubscriptions.findIndex(
      (sub) => sub.endpoint === subscription.endpoint
    );
    if (index >= 0) demoPushSubscriptions.splice(index, 1);
    return;
  }
  await supabase
    .from("push_subscriptions")
    .delete()
    .eq("user_id", userId)
    .eq("endpoint", subscription.endpoint);
}

async function sendWebPush(
  userId: string,
  reminder: ReminderRecord,
  db?: SupabaseClient
): Promise<ReminderDeliveryResult> {
  const config = getPushConfigStatus();
  if (!config.configured || !config.publicKey || !config.privateKey) {
    return { channel: reminder.channel, delivered: false, skipped: "push-not-configured" };
  }

  webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
  const subscriptions = await loadSubscriptions(userId, db);
  if (subscriptions.length === 0) {
    return { channel: reminder.channel, delivered: false, skipped: "no-subscriptions" };
  }

  const copy = reminderCopy(reminder);
  const payload = JSON.stringify({
    title: copy.title,
    body: copy.body,
    url: copy.url,
    tag: `reminder-${reminder.id}`,
  });

  let delivered = 0;
  for (const subscription of subscriptions) {
    try {
      await webpush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth_secret },
        },
        payload
      );
      delivered += 1;
    } catch (error) {
      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await removeSubscription(userId, subscription, db);
        continue;
      }
      log("warn", "reminder.push_failed", {
        userId,
        reminderId: reminder.id,
        statusCode: statusCode ?? null,
      });
    }
  }

  return {
    channel: reminder.channel,
    delivered: delivered > 0,
    skipped: delivered > 0 ? null : "push-send-failed",
  };
}

async function recipientEmail(
  userId: string,
  db?: SupabaseClient
): Promise<string | null> {
  if (!db) {
    return (await getUserProfile(userId)).email ?? null;
  }

  // Worker path: there is no signed-in session and public.profiles has no
  // email column, so read the address from the auth record instead.
  try {
    const { data, error } = await db.auth.admin.getUserById(userId);
    if (error) {
      log("warn", "reminder.email_lookup_failed", {
        userId,
        code: error.code ?? null,
      });
      return null;
    }
    return data.user?.email ?? null;
  } catch (error) {
    log("warn", "reminder.email_lookup_failed", {
      userId,
      code: error instanceof Error ? error.name : "unknown",
    });
    return null;
  }
}

async function sendEmail(
  userId: string,
  reminder: ReminderRecord,
  db?: SupabaseClient
): Promise<ReminderDeliveryResult> {
  const config = getReminderEmailConfig();
  if (!config.configured || !config.apiKey) {
    return { channel: reminder.channel, delivered: false, skipped: "email-not-configured" };
  }

  const email = await recipientEmail(userId, db);
  if (!email) {
    return { channel: reminder.channel, delivered: false, skipped: "no-email-address" };
  }

  const copy = reminderCopy(reminder);
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.from,
      to: [email],
      subject: copy.title,
      html: `<p>${copy.body}</p><p><a href="${baseUrl}${copy.url}">Open NIVORA</a></p>`,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    log("warn", "reminder.email_failed", {
      userId,
      reminderId: reminder.id,
      status: response.status,
      detail: detail.slice(0, 200),
    });
    return { channel: reminder.channel, delivered: false, skipped: "email-send-failed" };
  }

  return { channel: reminder.channel, delivered: true, skipped: null };
}

/**
 * Sends a claimed reminder through its configured transport. In-app reminders
 * need no external delivery; web push and email degrade to a logged skip when
 * their credentials are absent so the local demo never loses reminders.
 */
export async function deliverReminder(
  userId: string,
  reminder: ReminderRecord,
  db?: SupabaseClient
): Promise<ReminderDeliveryResult> {
  if (reminder.channel === "in_app") {
    return { channel: reminder.channel, delivered: true, skipped: null };
  }
  if (reminder.channel === "web_push") {
    return sendWebPush(userId, reminder, db);
  }
  return sendEmail(userId, reminder, db);
}
