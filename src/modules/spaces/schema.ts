import { z } from "zod";
import { SPACE_ICONS } from "@/lib/space-icons";

export { SPACE_ICONS } from "@/lib/space-icons";
export type { SpaceIcon } from "@/lib/space-icons";

const colorHex = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour such as #7B7FDA");

const spaceFields = {
  name: z.string().trim().min(2, "Space name is too short").max(60),
  color_hex: colorHex,
  icon: z.enum(SPACE_ICONS),
};

export const createSpaceSchema = z.object({
  ...spaceFields,
  color_hex: spaceFields.color_hex.default("#7B7FDA"),
  icon: spaceFields.icon.default("layers"),
});

export const updateSpaceSchema = z.object(spaceFields).partial();

export type CreateSpaceInput = z.infer<typeof createSpaceSchema>;
export type UpdateSpaceInput = z.infer<typeof updateSpaceSchema>;

/** Raised when a life-space name collides with an existing space (case-insensitive). */
export class SpaceNameConflictError extends Error {
  constructor() {
    super("A life space with that name already exists.");
    this.name = "SpaceNameConflictError";
  }
}

/** Turns a display name into the stable identifier stored in `life_spaces.slug`. */
export function slugifySpaceName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "space";
}

/** Resolves slug collisions by appending the first free numeric suffix. */
export function uniqueSpaceSlug(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let suffix = 2;
  while (used.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}
