import { z } from "zod";

const labelColor = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Use a hex colour such as #7B7FDA");

export const labelColorSchema = labelColor.default("#7B7FDA");

const labelFields = {
  name: z.string().trim().min(1, "Label name is required").max(50),
  color_hex: labelColor,
};

export const createLabelSchema = z.object({
  ...labelFields,
  color_hex: labelColorSchema,
});

export const updateLabelSchema = z.object(labelFields).partial();

export const setTaskLabelsSchema = z.object({
  label_ids: z.array(z.string().trim().min(1)).max(20),
});

export type CreateLabelInput = z.infer<typeof createLabelSchema>;
export type UpdateLabelInput = z.infer<typeof updateLabelSchema>;
