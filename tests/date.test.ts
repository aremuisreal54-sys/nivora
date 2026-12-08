import { describe, expect, it } from "vitest";
import {
  addDaysToDateKey,
  dateKeyFromInstant,
  dayBoundsUtc,
  timeFromInstant,
  zonedWallTimeToUtc,
} from "@/lib/date";

describe("Timezone date helpers", () => {
  it("converts wall-clock time in an IANA zone to a UTC instant", () => {
    expect(zonedWallTimeToUtc("2026-11-30", "09:00", "Africa/Lagos")).toBe(
      "2026-11-30T08:00:00.000Z"
    );
  });

  it("keeps wall-clock time stable across a DST transition", () => {
    expect(zonedWallTimeToUtc("2026-03-09", "09:00", "America/New_York")).toBe(
      "2026-03-09T13:00:00.000Z"
    );
    expect(timeFromInstant("2026-03-09T13:00:00.000Z", "America/New_York")).toBe("09:00");
  });

  it("computes a 23-hour local day on a spring-forward date", () => {
    const bounds = dayBoundsUtc("2026-03-08", "America/New_York");
    expect(bounds.start_at).toBe("2026-03-08T05:00:00.000Z");
    expect(bounds.end_at).toBe("2026-03-09T04:00:00.000Z");
  });

  it("rolls date keys across month and year boundaries", () => {
    expect(addDaysToDateKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(dateKeyFromInstant("2026-11-30T23:30:00.000Z", "Africa/Lagos")).toBe("2026-12-01");
  });
});
