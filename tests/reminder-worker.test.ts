import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReminderRecord } from "@/lib/demo-data";

type Row = Record<string, unknown>;

const USER_ID = "11111111-1111-4111-8111-111111111111";
const NOW = "2026-12-02T12:00:00.000Z";

const mocks = vi.hoisted(() => ({
  admin: null as SupabaseClient | null,
  serverClient: vi.fn(() => {
    throw new Error("worker code must not use the signed-in cookie client");
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseAdminClient: vi.fn(() => mocks.admin),
  createSupabaseServerClient: mocks.serverClient,
  getAuthenticatedUserId: vi.fn(),
}));

import { dispatchDueRemindersForWorker } from "@/modules/notifications/service";

interface Filter {
  op: "eq" | "in" | "lte";
  column: string;
  value: unknown;
}

function matches(row: Row, filters: Filter[]): boolean {
  return filters.every((filter) => {
    const current = row[filter.column];
    if (filter.op === "eq") return current === filter.value;
    if (filter.op === "in") return (filter.value as unknown[]).includes(current);
    return String(current) <= String(filter.value);
  });
}

/**
 * Minimal PostgREST stand-in that applies the filters a test writes, so a
 * query that forgets `queued` reminders really does return fewer rows.
 */
function createFakeDb(tables: Record<string, Row[]>) {
  const updates: Array<{ table: string; values: Row }> = [];

  const from = vi.fn((table: string) => {
    const rows = (tables[table] ??= []);
    const filters: Filter[] = [];
    let updateValues: Row | null = null;

    const builder = {
      select: () => builder,
      update: (values: Row) => {
        updateValues = values;
        return builder;
      },
      eq: (column: string, value: unknown) => {
        filters.push({ op: "eq", column, value });
        return builder;
      },
      in: (column: string, value: unknown[]) => {
        filters.push({ op: "in", column, value });
        return builder;
      },
      lte: (column: string, value: unknown) => {
        filters.push({ op: "lte", column, value });
        return builder;
      },
      limit: () => builder,
      maybeSingle: () => {
        if (updateValues) {
          const values = updateValues;
          const match = rows.find((row) => matches(row, filters));
          if (!match) return Promise.resolve({ data: null, error: null });
          Object.assign(match, values);
          updates.push({ table, values });
          return Promise.resolve({ data: { ...match }, error: null });
        }
        const match = rows.find((row) => matches(row, filters));
        return Promise.resolve({ data: match ? { ...match } : null, error: null });
      },
      then: (
        resolve: (value: unknown) => unknown,
        reject?: (reason: unknown) => unknown
      ) => {
        const matched = rows.filter((row) => matches(row, filters));
        if (updateValues) {
          const values = updateValues;
          for (const row of matched) Object.assign(row, values);
          updates.push({ table, values });
          return Promise.resolve({ data: matched, error: null }).then(resolve, reject);
        }
        return Promise.resolve({
          data: matched.map((row) => ({ ...row })),
          error: null,
        }).then(resolve, reject);
      },
    };

    return builder;
  });

  return { db: { from } as unknown as SupabaseClient, updates };
}

function reminder(overrides: Partial<ReminderRecord> = {}): Row {
  return {
    id: "reminder-1",
    user_id: USER_ID,
    target_type: "task",
    target_id: "task-1",
    remind_at: "2026-12-02T11:59:00.000Z",
    channel: "in_app",
    status: "pending",
    idempotency_key: "task:task-1:in_app:15",
    sent_at: null,
    created_at: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function tables(reminders: Row[]) {
  return {
    reminders,
    user_preferences: [
      {
        user_id: USER_ID,
        quiet_hours_start: null,
        quiet_hours_end: null,
      },
    ],
    profiles: [{ id: USER_ID, timezone: "UTC" }],
  };
}

beforeEach(() => {
  mocks.serverClient.mockClear();
});

describe("reminder worker dispatch", () => {
  it("fails closed when the service-role client is not configured", async () => {
    mocks.admin = null;

    const result = await dispatchDueRemindersForWorker(USER_ID, NOW);

    expect(result.configured).toBe(false);
    expect(result.dispatched).toEqual([]);
    expect(mocks.serverClient).not.toHaveBeenCalled();
  });

  it("dispatches a due pending reminder through the admin client", async () => {
    const { db, updates } = createFakeDb(tables([reminder()]));
    mocks.admin = db;

    const result = await dispatchDueRemindersForWorker(USER_ID, NOW);

    expect(result.configured).toBe(true);
    expect(result.dispatched).toHaveLength(1);
    expect(result.dispatched[0].status).toBe("sent");
    expect(updates).toContainEqual({
      table: "reminders",
      values: expect.objectContaining({ status: "sent" }),
    });
    expect(mocks.serverClient).not.toHaveBeenCalled();
  });

  it("retries reminders that were queued during quiet hours", async () => {
    const { db, updates } = createFakeDb(
      tables([
        reminder({
          status: "queued",
          channel: "email",
          id: "reminder-queued",
        }),
      ])
    );
    mocks.admin = db;

    const result = await dispatchDueRemindersForWorker(USER_ID, NOW);

    expect(result.dispatched).toHaveLength(1);
    expect(result.dispatched[0].id).toBe("reminder-queued");
    expect(updates).toContainEqual({
      table: "reminders",
      values: expect.objectContaining({ status: "sent" }),
    });
  });
});
