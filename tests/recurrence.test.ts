import { describe, expect, it } from "vitest";
import {
  expandRecurrence,
  nextOccurrenceAfter,
} from "@/modules/tasks/recurrence";

describe("RRULE recurrence engine", () => {
  it("expands weekly BYDAY rules within an inclusive range", () => {
    const result = expandRecurrence({
      rule: "FREQ=WEEKLY;BYDAY=MO,WE,FR",
      dtstart: "2026-11-30T09:00:00.000Z",
      rangeStart: "2026-11-30T00:00:00.000Z",
      rangeEnd: "2026-12-07T23:59:59.000Z",
      timeZone: "UTC",
    });

    expect(result).toEqual([
      "2026-11-30T09:00:00.000Z",
      "2026-12-02T09:00:00.000Z",
      "2026-12-04T09:00:00.000Z",
      "2026-12-07T09:00:00.000Z",
    ]);
  });

  it("preserves local wall-clock time across daylight saving time", () => {
    const result = expandRecurrence({
      rule: "FREQ=WEEKLY;BYDAY=MO",
      dtstart: "2026-03-02T14:00:00.000Z", // 09:00 EST
      rangeStart: "2026-03-02T00:00:00.000Z",
      rangeEnd: "2026-03-16T23:59:59.000Z",
      timeZone: "America/New_York",
    });

    expect(result).toEqual([
      "2026-03-02T14:00:00.000Z",
      "2026-03-09T13:00:00.000Z", // 09:00 EDT
      "2026-03-16T13:00:00.000Z",
    ]);
  });

  it("computes the next occurrence after completion", () => {
    expect(
      nextOccurrenceAfter(
        "FREQ=DAILY",
        "2026-11-30T17:00:00.000Z",
        "2026-11-30T17:00:00.000Z",
        "UTC"
      )
    ).toBe("2026-12-01T17:00:00.000Z");
  });
});
