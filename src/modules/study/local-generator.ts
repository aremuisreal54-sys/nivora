import type {
  StudyDifficulty,
  StudyDocumentRecord,
  StudyFlashcard,
  StudyGenerationInput,
  StudyQuestion,
  StudyResult,
} from "./types";
import {
  buildSourceExcerpt,
  pageNumbersIn,
  rankSentences,
  shortHeading,
  splitSentences,
  topKeywords,
  truncateAtWord,
} from "./text";

interface Definition {
  term: string;
  sentence: string;
  question: string;
  page: number | null;
}

type LocalInput = Omit<StudyGenerationInput, "document_ids">;

const MODE_LABELS: Record<StudyResult["mode"], string> = {
  summary: "Summary",
  explain: "Explanation",
  flashcards: "Flashcards",
  quiz: "Practice quiz",
  exam: "Exam practice",
};

function sentencePageMap(text: string): Map<string, number | null> {
  const pages = new Map<string, number | null>();
  const sections = text.split(/(?=\[Page \d+\])/);
  for (const section of sections) {
    const match = section.match(/\[Page (\d+)\]/);
    const page = match ? Number(match[1]) : null;
    for (const sentence of splitSentences(section)) {
      if (!pages.has(sentence)) pages.set(sentence, page);
    }
  }
  return pages;
}

function cleanTerm(value: string): string {
  return value
    .replace(/^(?:the|a|an)\s+/i, "")
    .replace(/[,:;]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractDefinitions(text: string): Definition[] {
  const definitions: Definition[] = [];
  const seen = new Set<string>();
  const pageMap = sentencePageMap(text);

  for (const sentence of splitSentences(text)) {
    const match = sentence.match(
      /^(?:(?:The|A|An)\s+)?([A-Za-z][A-Za-z0-9&/\- ]{1,55}?)\s+(is|are|refers to|means|describes)\s+(.{25,})$/i
    );
    if (!match) continue;
    const term = cleanTerm(match[1]);
    const verb = match[2].toLowerCase();
    const wordCount = term.split(/\s+/).length;
    if (!term || wordCount > 7 || term.length < 3) continue;
    if (/^(this|that|it|there|these|those|they|he|she|we|you|which|what)$/i.test(term)) {
      continue;
    }
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const displayTerm = term.charAt(0).toUpperCase() + term.slice(1);
    const question =
      verb === "are"
        ? `What are ${displayTerm}?`
        : verb === "refers to" || verb === "means"
          ? `What does ${displayTerm} mean?`
          : `What is ${displayTerm}?`;

    definitions.push({
      term: displayTerm,
      sentence,
      question,
      page: pageMap.get(sentence) ?? null,
    });
  }

  return definitions;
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

function uniqueOptions(correct: string, distractors: string[]): string[] {
  const seen = new Set([correct.toLowerCase()]);
  const options = [correct];
  for (const candidate of distractors) {
    const value = candidate.trim();
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    options.push(value);
    if (options.length === 4) break;
  }
  return options;
}

function buildMultipleChoice(
  definition: Definition,
  allTerms: string[],
  index: number,
  difficulty: StudyDifficulty
): StudyQuestion {
  const distractors = stableShuffle(
    allTerms.filter((term) => term.toLowerCase() !== definition.term.toLowerCase()),
    index + 11
  );
  const options = uniqueOptions(
    definition.term,
    [
      ...distractors,
      "a process unrelated to this topic",
      "an exception described elsewhere",
      "none of the listed options",
    ]
  );
  const shuffled = stableShuffle(options, index + 37);
  const question = definition.sentence.replace(
    new RegExp(definition.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
    "________"
  );

  return {
    id: `q-${index + 1}`,
    type: "mcq",
    question: question === definition.sentence ? `Complete the statement: ${definition.sentence}` : question,
    options: shuffled,
    answer_index: shuffled.findIndex((option) => option === definition.term),
    answer: definition.term,
    explanation: definition.sentence,
    difficulty,
  };
}

function buildQuestions(
  text: string,
  definitions: Definition[],
  focus: string,
  count: number,
  difficulty: StudyDifficulty,
  mode: "quiz" | "exam"
): StudyQuestion[] {
  const allTerms = definitions.map((definition) => definition.term);
  const questions: StudyQuestion[] = [];
  const shortAnswerCount = mode === "exam" ? 2 : 1;

  for (const definition of definitions) {
    if (questions.length >= count - shortAnswerCount) break;
    questions.push(
      buildMultipleChoice(definition, allTerms, questions.length, difficulty)
    );
  }

  // If the document has few definitions, turn other highly ranked statements
  // into short-answer prompts so the quiz still covers the source.
  if (questions.length < count) {
    const ranked = rankSentences(text, focus, count + definitions.length + 4);
    for (const sentence of ranked) {
      if (questions.length >= count) break;
      const heading = shortHeading(sentence.text);
      if (
        questions.some(
          (question) => question.answer === sentence.text || question.question.includes(heading)
        )
      ) {
        continue;
      }
      questions.push({
        id: `q-${questions.length + 1}`,
        type: "short",
        question:
          mode === "exam"
            ? `Discuss: ${heading}. Use evidence from the source in your answer.`
            : `Explain: ${heading}.`,
        options: [],
        answer_index: null,
        answer: sentence.text,
        explanation: sentence.text,
        difficulty,
      });
    }
  }

  // Exam mode always includes at least one open-ended synthesis question.
  if (mode === "exam" && questions.length < count) {
    const ranked = rankSentences(text, focus, 1);
    if (ranked[0]) {
      questions.push({
        id: `q-${questions.length + 1}`,
        type: "short",
        question: "Summarise the most important idea in this material and why it matters.",
        options: [],
        answer_index: null,
        answer: ranked[0].text,
        explanation:
          "A strong answer should state the main idea and connect it to the supporting evidence in the source.",
        difficulty,
      });
    }
  }

  return questions.slice(0, count);
}

function buildFlashcards(
  text: string,
  definitions: Definition[],
  focus: string,
  count: number
): StudyFlashcard[] {
  const cards: StudyFlashcard[] = [];
  const seen = new Set<string>();

  for (const definition of definitions) {
    if (cards.length >= count) break;
    const key = definition.term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cards.push({
      front: definition.question,
      back: definition.sentence,
    });
  }

  if (cards.length < count) {
    const ranked = rankSentences(text, focus, count + 6);
    const keywords = topKeywords(text, 30);
    for (const sentence of ranked) {
      if (cards.length >= count) break;
      const keyword = keywords.find(
        (word) => !seen.has(word) && sentence.text.toLowerCase().includes(word)
      );
      if (!keyword) continue;
      seen.add(keyword);
      cards.push({
        front: `What does the source say about “${keyword}”?`,
        back: sentence.text,
      });
    }
  }

  return cards;
}

function buildExplainSections(text: string, focus: string): StudyResult["sections"] {
  const ranked = rankSentences(text, focus, 6);
  return ranked.map((sentence) => ({
    heading: shortHeading(sentence.text),
    body: truncateAtWord(sentence.text, 700),
  }));
}

function documentLabel(documents: StudyDocumentRecord[]): string {
  if (documents.length === 1) return documents[0].title;
  return `${documents.length} documents`;
}

/**
 * Deterministic study generator used when Gemini is not configured or the
 * provider fails. It never invents facts: every sentence comes from the
 * uploaded source, so the study library remains useful offline.
 */
export function generateLocalStudyResult(
  documents: StudyDocumentRecord[],
  input: LocalInput
): StudyResult {
  const merged = documents.map((document) => document.extracted_text).join("\n\n");
  const excerpt = buildSourceExcerpt(documents, input.instructions, 60_000);
  const text = excerpt.text || merged;
  const definitions = extractDefinitions(text);
  const ranked = rankSentences(text, input.instructions, 8);
  const keywords = topKeywords(text, 12);
  const pages = excerpt.pages.length ? excerpt.pages : pageNumbersIn(merged);
  const requestedCount = Math.min(20, Math.max(3, input.question_count));
  const baseTitle = documentLabel(documents);

  let overview = "";
  let keyPoints: string[] = [];
  let sections: StudyResult["sections"] = [];
  let flashcards: StudyFlashcard[] = [];
  let questions: StudyQuestion[] = [];

  if (input.mode === "summary") {
    overview =
      ranked
        .slice(0, 2)
        .map((sentence) => sentence.text)
        .join(" ") || "The document does not contain enough selectable text to summarise.";
    keyPoints = ranked.map((sentence) => truncateAtWord(sentence.text, 240));
  } else if (input.mode === "explain") {
    overview =
      ranked[0]?.text ??
      "The document does not contain enough selectable text to build an explanation.";
    sections = buildExplainSections(text, input.instructions);
    keyPoints = keywords.slice(0, 8).map(
      (keyword) => `Key term: ${keyword}`
    );
  } else if (input.mode === "flashcards") {
    overview = `Flashcards extracted from ${baseTitle}. Open each card, answer it in your head, then reveal the source-backed answer.`;
    flashcards = buildFlashcards(text, definitions, input.instructions, requestedCount);
    keyPoints = keywords.slice(0, 6).map((keyword) => `Key term: ${keyword}`);
  } else {
    overview =
      input.mode === "exam"
        ? `Exam-style practice drawn from ${baseTitle}. The set mixes multiple-choice recall with written explanation.`
        : `Practice quiz drawn from ${baseTitle}. Choose an answer, then check the explanation.`;
    questions = buildQuestions(
      text,
      definitions,
      input.instructions,
      requestedCount,
      input.difficulty,
      input.mode
    );
    keyPoints = keywords.slice(0, 6).map((keyword) => `Key term: ${keyword}`);
  }

  if (input.instructions.trim()) {
    overview = `${overview}${overview ? " " : ""}Focus: ${input.instructions.trim()}.`;
  }

  return {
    mode: input.mode,
    title: `${baseTitle} — ${MODE_LABELS[input.mode]}`,
    overview,
    key_points: keyPoints,
    sections,
    flashcards,
    questions,
    source_pages: pages,
    provider: "local",
    notice:
      "Local study mode is active because no Gemini key is configured. The content is extracted and structured directly from your documents; add GEMINI_API_KEY for fuller explanations and more natural exam questions.",
  };
}
