import { describe, expect, it } from "vitest";
import {
  detectConflicts,
  findAvailableSlots,
  type TimeInterval,
} from "@/modules/calendar/conflict-engine";

describe("Calendar Conflict & Slot Engine", () => {
  const existing: TimeInterval[] = [
    {
      id: "evt-1",
      title: "BME 303 Lecture",
      start_at: "2026-11-30T09:00:00.000Z",
      end_at: "2026-11-30T11:00:00.000Z",
      is_busy: true,
    },
    {
      id: "evt-2",
      title: "Optional Reminder",
      start_at: "2026-11-30T11:30:00.000Z",
      end_at: "2026-11-30T12:00:00.000Z",
      is_busy: false,
    },
  ];

  it("detects overlapping intervals and computes overlap minutes", () => {
    const res = detectConflicts(
      {
        start_at: "2026-11-30T10:30:00.000Z",
        end_at: "2026-11-30T12:00:00.000Z",
      },
      existing
    );
    expect(res.hasConflict).toBe(true);
    expect(res.conflicts).toHaveLength(1);
    expect(res.conflicts[0].existingId).toBe("evt-1");
    expect(res.conflicts[0].overlapMinutes).toBe(30);
  });

  it("allows adjacent non-overlapping intervals and ignores non-busy items", () => {
    const res = detectConflicts(
      {
        start_at: "2026-11-30T11:00:00.000Z",
        end_at: "2026-11-30T12:00:00.000Z",
      },
      existing
    );
    expect(res.hasConflict).toBe(false);
    expect(res.conflicts).toHaveLength(0);
  });

  it("finds open scheduling windows respecting buffer minutes", () => {
    const slots = findAvailableSlots(
      "2026-11-30T08:00:00.000Z",
      "2026-11-30T14:00:00.000Z",
      existing,
      30,
      10
    );
    expect(slots).toEqual([
      {
        start_at: "2026-11-30T08:00:00.000Z",
        end_at: "2026-11-30T08:50:00.000Z",
        durationMinutes: 50,
      },
      {
        start_at: "2026-11-30T11:10:00.000Z",
        end_at: "2026-11-30T14:00:00.000Z",
        durationMinutes: 170,
      },
    ]);
  });
});
