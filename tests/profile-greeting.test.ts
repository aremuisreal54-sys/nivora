import { describe, expect, it } from "vitest";
import {
  displayName,
  firstName,
  greetingForHour,
  greetingPeriodForHour,
  profileInitials,
  safeNextPath,
  timeOfDayGreeting,
} from "@/lib/user-display";
import { updateProfileSchema } from "@/modules/profile/service";

describe("time-aware greetings", () => {
  it("greets morning, afternoon, and evening at the right boundaries", () => {
    expect(greetingForHour(0)).toBe("Good morning");
    expect(greetingForHour(11)).toBe("Good morning");
    expect(greetingForHour(12)).toBe("Good afternoon");
    expect(greetingForHour(17)).toBe("Good afternoon");
    expect(greetingForHour(18)).toBe("Good evening");
    expect(greetingForHour(23)).toBe("Good evening");
  });

  it("normalizes out-of-range hours", () => {
    expect(greetingForHour(24)).toBe("Good morning");
    expect(greetingForHour(-1)).toBe("Good evening");
    expect(greetingPeriodForHour(24)).toBe("morning");
    expect(greetingPeriodForHour(13)).toBe("afternoon");
  });

  it("respects the user's timezone", () => {
    const instant = new Date("2026-12-02T15:00:00.000Z");
    expect(timeOfDayGreeting(instant, "UTC")).toBe("Good afternoon");
    expect(timeOfDayGreeting(instant, "America/New_York")).toBe(
      "Good morning"
    );
    expect(timeOfDayGreeting(instant, "Asia/Tokyo")).toBe("Good morning");
  });
});

describe("profile display helpers", () => {
  it("extracts a friendly first name", () => {
    expect(firstName("  Alex Morgan ")).toBe("Alex");
    expect(firstName("")).toBeNull();
    expect(firstName(null)).toBeNull();
  });

  it("falls back from full name to email local-part", () => {
    expect(displayName("Alex Morgan", "alex@example.com")).toBe("Alex");
    expect(displayName(null, "jordan@example.com")).toBe("jordan");
    expect(displayName(null, null)).toBe("there");
  });

  it("builds avatar initials", () => {
    expect(profileInitials("Alex Morgan")).toBe("AM");
    expect(profileInitials("Alex")).toBe("AL");
    expect(profileInitials(null, "jordan@example.com")).toBe("JO");
    expect(profileInitials(null, null)).toBe("N");
  });
});

describe("post-login redirects", () => {
  it("only allows same-origin absolute paths", () => {
    expect(safeNextPath("/tasks?view=board")).toBe("/tasks?view=board");
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath("https://evil.example.com")).toBe("/");
    expect(safeNextPath("//evil.example.com")).toBe("/");
    // Browsers turn a backslash after the leading slash into `//`.
    expect(safeNextPath("/\\evil.example.com")).toBe("/");
    expect(safeNextPath("/tasks\\..\\evil")).toBe("/");
    // `%5C` arrives decoded from URLSearchParams, but cover both forms.
    expect(safeNextPath("/%5Cevil.example.com")).toBe("/");
    expect(safeNextPath("/safe\\path")).toBe("/");
    expect(safeNextPath("/tasks\nSet-Cookie: x=y")).toBe("/");
    expect(safeNextPath("  /tasks  ")).toBe("/tasks");
  });
});

describe("profile update validation", () => {
  it("accepts and trims a valid display name", () => {
    expect(updateProfileSchema.parse({ full_name: "  Alex Morgan  " })).toEqual({
      full_name: "Alex Morgan",
    });
  });

  it("requires a non-empty name when one is provided", () => {
    expect(updateProfileSchema.safeParse({ full_name: "   " }).success).toBe(
      false
    );
    expect(updateProfileSchema.safeParse({ full_name: "A" }).success).toBe(true);
  });

  it("rejects empty updates and invalid avatar URLs", () => {
    expect(updateProfileSchema.safeParse({}).success).toBe(false);
    expect(
      updateProfileSchema.safeParse({ avatar_url: "not-a-url" }).success
    ).toBe(false);
    expect(updateProfileSchema.safeParse({ timezone: "Africa/Lagos" }).success).toBe(
      true
    );
  });
});
