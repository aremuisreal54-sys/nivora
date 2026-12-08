import { describe, expect, it } from "vitest";
import { nextTheme, resolveStoredTheme } from "@/lib/theme";
import { friendlyError } from "@/lib/use-speech-recognition";

describe("theme helpers", () => {
  it("prefers a valid stored theme over the system preference", () => {
    expect(resolveStoredTheme("light", false)).toBe("light");
    expect(resolveStoredTheme("dark", true)).toBe("dark");
  });

  it("falls back to the system preference when nothing usable is stored", () => {
    expect(resolveStoredTheme(null, true)).toBe("light");
    expect(resolveStoredTheme("sepia", false)).toBe("dark");
  });

  it("toggles between light and dark", () => {
    expect(nextTheme("dark")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
  });
});

describe("voice error messages", () => {
  it("explains permission and device failures in plain language", () => {
    expect(friendlyError("not-allowed")).toMatch(/permission/i);
    expect(friendlyError("service-not-allowed")).toMatch(/permission/i);
    expect(friendlyError("audio-capture")).toMatch(/microphone/i);
    expect(friendlyError("network")).toMatch(/network/i);
    expect(friendlyError("no-speech")).toMatch(/no speech/i);
    expect(friendlyError("unknown")).toMatch(/try again/i);
  });

  it("stays quiet when the user deliberately aborts", () => {
    expect(friendlyError("aborted")).toBe("");
  });
});
