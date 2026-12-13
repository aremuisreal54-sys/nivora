import { GoogleGenAI, Type } from "@google/genai";
import { getGeminiApiKey, getGeminiModel, getGeminiTimeoutMs } from "@/lib/env";
import { log } from "@/lib/logger";
import type {
  StudyDifficulty,
  StudyDocumentRecord,
  StudyFlashcard,
  StudyGenerationInput,
  StudyQuestion,
  StudyResult,
  StudySection,
} from "./types";
import { buildSourceExcerpt, truncateAtWord } from "./text";

type GenerationInput = Omit<StudyGenerationInput, "document_ids">;

const studyResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    overview: { type: Type.STRING },
    key_points: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          heading: { type: Type.STRING },
          body: { type: Type.STRING },
        },
        required: ["heading", "body"],
      },
    },
    flashcards: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          front: { type: Type.STRING },
          back: { type: Type.STRING },
        },
        required: ["front", "back"],
      },
    },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, enum: ["mcq", "short"] },
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          answer: { type: Type.STRING },
          explanation: { type: Type.STRING },
          difficulty: { type: Type.STRING, enum: ["easy", "medium", "hard"] },
        },
        required: ["type", "question", "answer", "explanation", "difficulty"],
      },
    },
  },
  required: ["title", "overview", "key_points", "sections", "flashcards", "questions"],
};

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.map(asString).filter(Boolean)
    : [];
}

function normalizeDifficulty(value: unknown, fallback: StudyDifficulty): StudyDifficulty {
  return value === "easy" || value === "medium" || value === "hard"
    ? value
    : fallback;
}

function normalizeOptions(value: unknown): string[] {
  return asStringArray(value).filter(
    (option, index, options) =>
      options.findIndex((candidate) => candidate.toLowerCase() === option.toLowerCase()) ===
      index
  );
}

function stableShuffle<T>(items: T[], seed: number): T[] {
  const copy = [...items];
  let state = Math.max(1, seed);
  for (let index = copy.length - 1; index > 0; index -= 1) {
    state = (state * 1664525 + 1013904223) % 4294967296;
    const swapIndex = state % (index + 1);
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

function normalizeQuestions(
  value: unknown,
  difficulty: StudyDifficulty
): StudyQuestion[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((raw, index): StudyQuestion | null => {
      if (!raw || typeof raw !== "object") return null;
      const item = raw as Record<string, unknown>;
      const type = item.type === "short" ? "short" : "mcq";
      const question = asString(item.question);
      const answer = asString(item.answer);
      const explanation = asString(item.explanation) || answer;
      if (!question || !answer) return null;

      if (type === "short") {
        return {
          id: `q-${index + 1}`,
          type: "short" as const,
          question,
          options: [],
          answer_index: null,
          answer,
          explanation,
          difficulty: normalizeDifficulty(item.difficulty, difficulty),
        };
      }

      let options = normalizeOptions(item.options);
      if (!options.some((option) => option.toLowerCase() === answer.toLowerCase())) {
        options = [...options.slice(0, 3), answer];
      }
      options = stableShuffle(options, index + 29).slice(0, 4);
      const answerIndex = options.findIndex(
        (option) => option.toLowerCase() === answer.toLowerCase()
      );

      return {
        id: `q-${index + 1}`,
        type: "mcq" as const,
        question,
        options,
        answer_index: answerIndex >= 0 ? answerIndex : null,
        answer,
        explanation,
        difficulty: normalizeDifficulty(item.difficulty, difficulty),
      };
    })
    .filter((question): question is StudyQuestion => question !== null);
}

function modeInstructions(mode: StudyResult["mode"], count: number): string {
  switch (mode) {
    case "summary":
      return [
        "Produce a concise study summary.",
        "Write a 2–3 sentence overview.",
        "Return 6–10 key_points, each a complete, self-contained statement from the source.",
        "Leave sections, flashcards, and questions empty.",
      ].join("\n");
    case "explain":
      return [
        "Explain the material as a patient tutor would to a university student.",
        "Write a short overview, then 3–6 sections. Each section needs a clear heading and a body that explains one concept in plain language while staying grounded in the source.",
        "Include 5–8 key_points of terms or takeaways.",
        "Leave flashcards and questions empty.",
      ].join("\n");
    case "flashcards":
      return [
        `Create exactly ${count} flashcards for active recall.`,
        "Fronts must be specific questions or prompts; backs must be accurate, source-grounded answers.",
        "Prefer definitions, mechanisms, comparisons, and formulas that appear in the source.",
        "Include 4–8 key_points. Leave sections and questions empty.",
      ].join("\n");
    case "quiz":
      return [
        `Create exactly ${count} practice-quiz questions.`,
        "Use mostly multiple-choice questions, plus at most one short-answer question.",
        "Every mcq must have exactly 4 options and the `answer` field must exactly match one option.",
        "Explanations must cite the relevant source idea, not external knowledge.",
        "Leave sections and flashcards empty.",
      ].join("\n");
    case "exam":
      return [
        `Create exactly ${count} exam-style questions.`,
        "Mix multiple-choice recall with 2–4 written questions that require synthesis or explanation.",
        "Every mcq must have exactly 4 options and the `answer` field must exactly match one option.",
        "Written questions should use command words such as compare, derive, explain, or discuss.",
        "Explanations/model answers must stay grounded in the source.",
        "Leave sections and flashcards empty.",
      ].join("\n");
  }
}

function parseJsonResponse(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error("Study provider returned non-JSON content.");
  }
}

export async function generateStudyResultWithGemini(
  documents: StudyDocumentRecord[],
  input: GenerationInput
): Promise<StudyResult | null> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  const excerpt = buildSourceExcerpt(documents, input.instructions, 90_000);
  if (!excerpt.text.trim()) return null;

  const documentLabel =
    documents.length === 1 ? documents[0].title : `${documents.length} documents`;
  const requestCount = Math.min(20, Math.max(3, input.question_count));
  const prompt = [
    "MODE:",
    modeInstructions(input.mode, requestCount),
    "",
    `DIFFICULTY: ${input.difficulty}`,
    input.instructions.trim()
      ? `USER FOCUS / EXTRA INSTRUCTIONS: ${input.instructions.trim()}`
      : "USER FOCUS / EXTRA INSTRUCTIONS: none",
    "",
    "SOURCE_TEXT:",
    excerpt.text,
  ].join("\n");

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { timeout: getGeminiTimeoutMs() },
    });
    const response = await ai.models.generateContent({
      model: getGeminiModel(),
      contents: prompt,
      config: {
        systemInstruction: [
          "You are NOVA Study, an academic tutor inside NIVORA.",
          "Use ONLY the supplied SOURCE_TEXT. Never invent facts, citations, numbers, or page references.",
          "If the source lacks enough detail for an item, return fewer items instead of guessing.",
          "Keep language clear, exam-focused, and appropriate for a university student.",
          "Return one valid JSON object that matches the requested schema. Do not wrap it in markdown.",
        ].join("\n"),
        temperature: 0.3,
        responseMimeType: "application/json",
        responseSchema: studyResponseSchema,
        maxOutputTokens: input.mode === "exam" ? 8192 : 6144,
      },
    });

    if (!response.text?.trim()) return null;
     const parsed = parseJsonResponse(response.text);

    const sections: StudySection[] = Array.isArray(parsed.sections)
      ? parsed.sections
          .map((raw) => {
            if (!raw || typeof raw !== "object") return null;
            const section = raw as Record<string, unknown>;
            const heading = asString(section.heading);
            const body = asString(section.body);
            return heading && body ? { heading, body } : null;
          })
          .filter((section): section is StudySection => section !== null)
      : [];

    const flashcards: StudyFlashcard[] = Array.isArray(parsed.flashcards)
      ? parsed.flashcards
          .map((raw) => {
            if (!raw || typeof raw !== "object") return null;
            const card = raw as Record<string, unknown>;
            const front = asString(card.front);
            const back = asString(card.back);
            return front && back ? { front, back } : null;
          })
          .filter((card): card is StudyFlashcard => card !== null)
      : [];

    return {
      mode: input.mode,
      title:
        asString(parsed.title) ||
        `${documentLabel} — ${input.mode.charAt(0).toUpperCase()}${input.mode.slice(1)}`,
      overview: truncateAtWord(asString(parsed.overview), 1600),
      key_points: asStringArray(parsed.key_points).slice(0, 12),
      sections: sections.slice(0, 8),
      flashcards: flashcards.slice(0, requestCount),
      questions: normalizeQuestions(parsed.questions, input.difficulty).slice(0, requestCount),
      source_pages: excerpt.pages,
      provider: "gemini",
      notice: null,
    };
  } catch (error) {
    log("warn", "study.gemini_fallback", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
