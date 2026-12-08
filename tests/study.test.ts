import { describe, expect, it } from "vitest";
import {
  buildPageLabelledText,
  buildSourceExcerpt,
  chunkDocument,
  pageNumbersIn,
  topKeywords,
  tokenize,
} from "@/modules/study/text";
import { generateLocalStudyResult } from "@/modules/study/local-generator";
import {
  generateStudySchema,
  uploadStudyDocumentSchema,
} from "@/modules/study/schema";
import type { StudyDocumentRecord } from "@/modules/study/types";

const SOURCE = `[Page 1]
Photosynthesis is the process by which green plants use sunlight to synthesise food from carbon dioxide and water. Chlorophyll is the green pigment that absorbs light energy inside the chloroplast.

[Page 2]
The light-dependent reactions produce ATP and NADPH, while the Calvin cycle fixes carbon dioxide into glucose. Respiration is the process that releases energy from glucose inside living cells.`;

function makeDocument(overrides: Partial<StudyDocumentRecord> = {}): StudyDocumentRecord {
  const text = overrides.extracted_text ?? SOURCE;
  return {
    id: "doc-1",
    user_id: "user-1",
    title: "Photosynthesis Notes",
    file_name: "photosynthesis.pdf",
    mime_type: "application/pdf",
    size_bytes: 2048,
    page_count: 2,
    text_length: text.length,
    storage_path: null,
    extracted_text: text,
    status: "ready",
    error_message: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("study text helpers", () => {
  it("labels pages and strips empty pages", () => {
    expect(buildPageLabelledText(["Hello world", "   "])).toBe(
      "[Page 1]\nHello world"
    );
  });

  it("reads page markers without duplicates", () => {
    expect(pageNumbersIn("[Page 1]\nA\n[Page 1]\nB\n[Page 4]\nC")).toEqual([1, 4]);
  });

  it("tokenises content without stop words or short tokens", () => {
    const words = tokenize("The photosynthesis is a process of chlorophyll");
    expect(words).toContain("photosynthesis");
    expect(words).toContain("chlorophyll");
    expect(words).not.toContain("the");
    expect(words).not.toContain("is");
  });

  it("ranks the most frequent keyword first", () => {
    const keywords = topKeywords(
      "chlorophyll absorbs light. chlorophyll reflects green light. the pigment chlorophyll."
    );
    expect(keywords[0]).toBe("chlorophyll");
  });

  it("keeps the source page attached to each chunk", () => {
    const pages = chunkDocument(SOURCE).map((chunk) => chunk.page);
    expect(pages).toContain(1);
    expect(pages).toContain(2);
  });

  it("builds a bounded excerpt that covers the opening pages", () => {
    const excerpt = buildSourceExcerpt([makeDocument()], "", 100_000);
    expect(excerpt.text).toContain("Photosynthesis");
    expect(excerpt.pages).toEqual([1, 2]);
  });
});

describe("local study generator", () => {
  it("summarises the source without inventing content", () => {
    const result = generateLocalStudyResult([makeDocument()], {
      mode: "summary",
      question_count: 8,
      difficulty: "medium",
      instructions: "",
    });

    expect(result.provider).toBe("local");
    expect(result.mode).toBe("summary");
    expect(result.title).toContain("Summary");
    expect(result.overview.length).toBeGreaterThan(0);
    expect(result.key_points.length).toBeGreaterThan(0);
    expect(result.flashcards).toHaveLength(0);
    expect(result.questions).toHaveLength(0);
    expect(result.notice).toContain("GEMINI_API_KEY");
    expect(result.source_pages).toEqual([1, 2]);
  });

  it("builds flashcards with a prompt and a source-backed answer", () => {
    const result = generateLocalStudyResult([makeDocument()], {
      mode: "flashcards",
      question_count: 5,
      difficulty: "medium",
      instructions: "",
    });

    expect(result.flashcards.length).toBeGreaterThan(0);
    for (const card of result.flashcards) {
      expect(card.front).not.toBe("");
      expect(card.back).not.toBe("");
    }
    expect(result.flashcards.some((card) => card.back.includes("Photosynthesis"))).toBe(
      true
    );
  });

  it("creates multiple-choice questions whose answer is one of the options", () => {
    const result = generateLocalStudyResult([makeDocument()], {
      mode: "quiz",
      question_count: 5,
      difficulty: "hard",
      instructions: "",
    });

    expect(result.questions.length).toBeGreaterThan(0);
    expect(result.questions.some((question) => question.type === "mcq")).toBe(true);

    for (const question of result.questions) {
      if (question.type !== "mcq") continue;
      expect(question.options).toHaveLength(4);
      expect(question.answer_index).not.toBeNull();
      expect(question.options[question.answer_index as number]).toBe(question.answer);
    }
  });

  it("mixes written questions into an exam practice set", () => {
    const result = generateLocalStudyResult([makeDocument()], {
      mode: "exam",
      question_count: 6,
      difficulty: "medium",
      instructions: "exam revision",
    });

    expect(result.questions.some((question) => question.type === "short")).toBe(true);
    expect(result.overview).toContain("Focus: exam revision");
  });

  it("explains the material with headed sections", () => {
    const result = generateLocalStudyResult([makeDocument()], {
      mode: "explain",
      question_count: 8,
      difficulty: "easy",
      instructions: "",
    });

    expect(result.sections.length).toBeGreaterThan(0);
    expect(result.sections[0].heading).not.toBe("");
    expect(result.sections[0].body).not.toBe("");
  });

  it("falls back gracefully when no text is available", () => {
    const result = generateLocalStudyResult(
      [makeDocument({ extracted_text: "", text_length: 0 })],
      {
        mode: "summary",
        question_count: 8,
        difficulty: "medium",
        instructions: "",
      }
    );

    expect(result.mode).toBe("summary");
    expect(result.key_points).toHaveLength(0);
  });
});

describe("study request validation", () => {
  it("applies friendly generation defaults", () => {
    expect(generateStudySchema.parse({ document_ids: ["doc-1"] })).toEqual({
      document_ids: ["doc-1"],
      mode: "summary",
      question_count: 8,
      difficulty: "medium",
      instructions: "",
    });
  });

  it("rejects empty or oversized document selections and unknown modes", () => {
    expect(generateStudySchema.safeParse({ document_ids: [] }).success).toBe(false);
    expect(
      generateStudySchema.safeParse({ document_ids: Array.from({ length: 9 }, (_, i) => `doc-${i}`) })
        .success
    ).toBe(false);
    expect(
      generateStudySchema.safeParse({ document_ids: ["doc-1"], mode: "nonsense" }).success
    ).toBe(false);
  });

  it("validates the optional upload title", () => {
    expect(uploadStudyDocumentSchema.parse({})).toEqual({ title: undefined });
    expect(uploadStudyDocumentSchema.parse({ title: "  Lecture 4  " })).toEqual({
      title: "Lecture 4",
    });
    expect(
      uploadStudyDocumentSchema.safeParse({ title: "x".repeat(201) }).success
    ).toBe(false);
  });
});
