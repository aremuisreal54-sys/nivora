import { z } from "zod";

export const studyModeSchema = z.enum([
  "summary",
  "explain",
  "flashcards",
  "quiz",
  "exam",
]);

export const studyDifficultySchema = z.enum(["easy", "medium", "hard"]);

export const generateStudySchema = z.object({
  document_ids: z.array(z.string().trim().min(1)).min(1).max(8),
  mode: studyModeSchema.default("summary"),
  question_count: z.number().int().min(3).max(20).default(8),
  difficulty: studyDifficultySchema.default("medium"),
  instructions: z.string().trim().max(2000).default(""),
});

export const uploadStudyDocumentSchema = z.object({
  title: z.string().trim().max(200).optional(),
});

export type GenerateStudyInput = z.infer<typeof generateStudySchema>;
