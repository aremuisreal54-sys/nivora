import { describe, expect, it } from "vitest";
import {
  createSpaceSchema,
  slugifySpaceName,
  uniqueSpaceSlug,
  updateSpaceSchema,
} from "@/modules/spaces/schema";

describe("life space slugs", () => {
  it("normalises display names", () => {
    expect(slugifySpaceName("Academic")).toBe("academic");
    expect(slugifySpaceName("Health & Spiritual")).toBe("health-spiritual");
    expect(slugifySpaceName("  Café / Créatif  ")).toBe("cafe-creatif");
  });

  it("falls back to a usable slug when no letters or numbers remain", () => {
    expect(slugifySpaceName("!!!")).toBe("space");
    expect(slugifySpaceName("")).toBe("space");
  });

  it("caps the slug length", () => {
    expect(slugifySpaceName("a".repeat(80))).toHaveLength(48);
  });

  it("appends the first free numeric suffix on collision", () => {
    expect(uniqueSpaceSlug("academic", [])).toBe("academic");
    expect(uniqueSpaceSlug("academic", ["academic"])).toBe("academic-2");
    expect(uniqueSpaceSlug("academic", ["academic", "academic-2"])).toBe(
      "academic-3"
    );
  });
});

describe("life space input validation", () => {
  it("applies friendly defaults", () => {
    expect(createSpaceSchema.parse({ name: "  Faith  " })).toEqual({
      name: "Faith",
      color_hex: "#7B7FDA",
      icon: "layers",
    });
  });

  it("accepts overrides", () => {
    expect(
      createSpaceSchema.parse({
        name: "Health",
        color_hex: "#ec4899",
        icon: "heart",
      })
    ).toEqual({ name: "Health", color_hex: "#ec4899", icon: "heart" });
  });

  it("rejects short names, bad colours, and unknown icons", () => {
    expect(createSpaceSchema.safeParse({ name: "A" }).success).toBe(false);
    expect(
      createSpaceSchema.safeParse({ name: "Valid", color_hex: "indigo" }).success
    ).toBe(false);
    expect(
      createSpaceSchema.safeParse({ name: "Valid", icon: "rocket" }).success
    ).toBe(false);
  });

  it("allows partial updates", () => {
    expect(updateSpaceSchema.parse({ color_hex: "#10b981" })).toEqual({
      color_hex: "#10b981",
    });
    expect(updateSpaceSchema.parse({})).toEqual({});
  });
});
