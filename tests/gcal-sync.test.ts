import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import {
  mapEventToGooglePayload,
  mapTaskToGooglePayload,
} from "@/modules/integrations/gcal/mapper";

// Token encryption is fail-closed; tests supply a local-only key.
process.env.TOKEN_ENCRYPTION_KEY = "nivora-test-only-encryption-key-32chars";

describe("Google Calendar Sync Mapper & Crypto", () => {
  it("encrypts and decrypts OAuth tokens with AES-256-GCM", () => {
    const original = "ya29.a0AfH6SM-test-refresh-token-12345";
    const encrypted = encryptSecret(original);
    expect(encrypted).not.toContain(original);
    expect(encrypted.split(".")).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe(original);
  });

  it("refuses to encrypt when TOKEN_ENCRYPTION_KEY is missing", () => {
    const original = process.env.TOKEN_ENCRYPTION_KEY;
    delete process.env.TOKEN_ENCRYPTION_KEY;
    try {
      expect(() => encryptSecret("secret")).toThrow(/TOKEN_ENCRYPTION_KEY/);
    } finally {
      process.env.TOKEN_ENCRYPTION_KEY = original;
    }
  });

  it("maps a NIVORA task with due_at into a Google Calendar event", () => {
    const payload = mapTaskToGooglePayload(
      {
        id: "task-99",
        title: "Submit BME 303 Report",
        description: "Upload PDF",
        status: "in_progress",
        priority: "urgent",
        due_at: "2026-12-08T17:00:00.000Z",
        estimated_minutes: 45,
      },
      "Africa/Lagos"
    );

    expect(payload).not.toBeNull();
    expect(payload!.summary).toBe("[Task] Submit BME 303 Report");
    expect(payload!.start.dateTime).toBe("2026-12-08T16:15:00.000Z");
    expect(payload!.end.dateTime).toBe("2026-12-08T17:00:00.000Z");
    expect(payload!.extendedProperties.private).toEqual({
      nivoraId: "task-99",
      nivoraType: "task",
    });
  });

  it("prefixes completed tasks with [Done] and skips cancelled or undated tasks", () => {
    const done = mapTaskToGooglePayload({
      id: "task-done",
      title: "Morning run",
      description: null,
      status: "completed",
      priority: "medium",
      due_at: "2026-12-08T07:30:00.000Z",
      estimated_minutes: null,
    });
    expect(done?.summary).toBe("[Done] Morning run");

    expect(
      mapTaskToGooglePayload({
        id: "task-cancelled",
        title: "Cancelled",
        description: null,
        status: "cancelled",
        priority: "low",
        due_at: "2026-12-08T07:30:00.000Z",
        estimated_minutes: 30,
      })
    ).toBeNull();

    expect(
      mapTaskToGooglePayload({
        id: "task-inbox",
        title: "No date",
        description: null,
        status: "inbox",
        priority: "low",
        due_at: null,
        estimated_minutes: 30,
      })
    ).toBeNull();
  });

  it("maps a NIVORA event cleanly to Google Calendar format", () => {
    const payload = mapEventToGooglePayload({
      id: "evt-12",
      title: "BME 303 Lecture",
      description: "Biomechanics",
      location: "LT-2",
      start_at: "2026-12-08T09:00:00.000Z",
      end_at: "2026-12-08T11:00:00.000Z",
      category: "academic",
    });

    expect(payload.summary).toBe("BME 303 Lecture");
    expect(payload.location).toBe("LT-2");
    expect(payload.extendedProperties.private.nivoraType).toBe("event");
  });
});
