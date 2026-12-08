// Kept free of validation libraries so client components can import the icon
// list without bundling the server-side Zod schemas.
export const SPACE_ICONS = [
  "layers",
  "graduation-cap",
  "user",
  "briefcase",
  "heart",
  "home",
  "activity",
  "sparkles",
] as const;

export type SpaceIcon = (typeof SPACE_ICONS)[number];
