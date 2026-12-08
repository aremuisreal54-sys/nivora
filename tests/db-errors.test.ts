import { describe, expect, it } from "vitest";
import {
  DATABASE_SETUP_MESSAGE,
  isDatabaseUnavailable,
  isDatabaseUnavailableError,
} from "@/lib/supabase/errors";

describe("database availability helpers", () => {
  it("treats missing grants and missing tables as unprovisioned", () => {
    expect(
      isDatabaseUnavailable({ code: "42501", message: "permission denied" })
    ).toBe(true);
    expect(
      isDatabaseUnavailable({ code: "PGRST205", message: "missing" })
    ).toBe(true);
    expect(
      isDatabaseUnavailable({
        code: "42P01",
        message: 'relation "public.tasks" does not exist',
      })
    ).toBe(true);
  });

  it("detects PostgREST messages after the code has been lost", () => {
    expect(
      isDatabaseUnavailable({
        message: "permission denied for table profiles",
      })
    ).toBe(true);
    expect(
      isDatabaseUnavailable({
        message:
          "Could not find the table 'public.spaces' in the schema cache",
      })
    ).toBe(true);
    expect(
      isDatabaseUnavailableError(
        new Error("permission denied for schema public")
      )
    ).toBe(true);
    expect(
      isDatabaseUnavailableError({
        code: "PGRST205",
        message: "Could not find the table 'public.community_groups' in the schema cache",
      })
    ).toBe(true);
    const wrapped = new Error("Community request failed", {
      cause: { code: "42501", message: "permission denied for table profiles" },
    });
    expect(isDatabaseUnavailableError(wrapped)).toBe(true);
  });

  it("does not flag unrelated failures", () => {
    expect(isDatabaseUnavailable(null)).toBe(false);
    expect(isDatabaseUnavailable({ code: "23505", message: "duplicate key" })).toBe(
      false
    );
    expect(isDatabaseUnavailableError(new Error("Network request failed"))).toBe(
      false
    );
    expect(isDatabaseUnavailableError("not an error")).toBe(false);
    expect(DATABASE_SETUP_MESSAGE).toContain("supabase/setup.sql");
  });
});
