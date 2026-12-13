import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReminderRecord } from "@/lib/demo-data";
import { deliverReminder } from "@/modules/notifications/transports";

const USER_ID = "11111111-1111-4111-8111-111111111111";

const reminder: ReminderRecord = {
  id: "reminder-email",
  user_id: USER_ID,
  target_type: "task",
  target_id: "task-1",
  remind_at: "2026-12-02T11:59:00.000Z",
  channel: "email",
  status: "sent",
  idempotency_key: "task:task-1:email:15",
  sent_at: "2026-12-02T12:00:00.000Z",
  created_at: "2026-12-01T00:00:00.000Z",
};

function createDb(email: string | null) {
  const from = vi.fn(() => {
    throw new Error("worker email lookup must not read public.profiles");
  });
  const getUserById = vi.fn(async () => ({
    data: { user: email ? { id: USER_ID, email } : { id: USER_ID } },
    error: null,
  }));
  return {
    db: {
      from,
      auth: { admin: { getUserById } },
    } as unknown as SupabaseClient,
    from,
    getUserById,
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("reminder email delivery", () => {
  it("reads the address from the auth record on the worker path", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_123");
    const fetchMock = vi.fn(async () => ({ ok: true, text: async () => "" }));
    vi.stubGlobal("fetch", fetchMock);
    const { db, from, getUserById } = createDb("student@example.com");

    const result = await deliverReminder(USER_ID, reminder, db);

    expect(result).toEqual({ channel: "email", delivered: true, skipped: null });
    expect(getUserById).toHaveBeenCalledWith(USER_ID);
    expect(from).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).to).toEqual(["student@example.com"]);
  });

  it("skips delivery when the auth record has no email address", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_123");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { db } = createDb(null);

    const result = await deliverReminder(USER_ID, reminder, db);

    expect(result).toEqual({
      channel: "email",
      delivered: false,
      skipped: "no-email-address",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
