import { describe, expect, it } from "vitest";
import {
  isActiveReminder,
  isDueReminder,
  reminderTargetLabel,
  reminderTimingLabel,
} from "@/lib/reminder-status";

const NOW = new Date("2026-12-02T12:00:00.000Z");

describe("reminder inbox helpers", () => {
  it("keeps pending, queued, and sent reminders active", () => {
    expect(isActiveReminder("pending")).toBe(true);
    expect(isActiveReminder("queued")).toBe(true);
    expect(isActiveReminder("sent")).toBe(true);
    expect(isActiveReminder("dismissed")).toBe(false);
    expect(isActiveReminder("failed")).toBe(false);
  });

  it("detects due reminders", () => {
    expect(isDueReminder("2026-12-02T11:59:00.000Z", NOW)).toBe(true);
    expect(isDueReminder("2026-12-02T12:00:00.000Z", NOW)).toBe(true);
    expect(isDueReminder("2026-12-02T12:01:00.000Z", NOW)).toBe(false);
    expect(isDueReminder("not-a-date", NOW)).toBe(false);
  });

  it("formats relative reminder timing", () => {
    expect(reminderTimingLabel("2026-12-02T11:59:30.000Z", NOW)).toBe("now");
    expect(reminderTimingLabel("2026-12-02T12:25:00.000Z", NOW)).toBe(
      "in 25 min"
    );
    expect(reminderTimingLabel("2026-12-02T11:48:00.000Z", NOW)).toBe(
      "12 min ago"
    );
    expect(reminderTimingLabel("2026-12-02T15:00:00.000Z", NOW)).toBe(
      "in 3 hr"
    );
    expect(reminderTimingLabel("2026-12-04T12:00:00.000Z", NOW)).toBe(
      "in 2 days"
    );
  });

  it("labels reminder target types", () => {
    expect(reminderTargetLabel("task")).toBe("Task");
    expect(reminderTargetLabel("event")).toBe("Event");
    expect(reminderTargetLabel("assignment")).toBe("Assignment");
    expect(reminderTargetLabel("exam")).toBe("Exam");
    expect(reminderTargetLabel("other")).toBe("Reminder");
  });
});
