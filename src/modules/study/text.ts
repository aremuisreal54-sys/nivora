import type { StudyDocumentRecord } from "./types";

const STOPWORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "your", "with", "this",
  "that", "from", "have", "has", "had", "was", "were", "will", "would",
  "can", "could", "should", "into", "about", "which", "their", "there",
  "these", "those", "they", "them", "then", "than", "when", "where", "what",
  "while", "also", "such", "using", "used", "use", "its", "it's", "our",
  "out", "any", "all", "each", "more", "most", "some", "may", "might",
  "must", "been", "being", "other", "only", "over", "under", "between",
  "through", "during", "before", "after", "above", "below", "because",
  "however", "therefore", "thus", "very", "much", "many", "both", "either",
]);

const PAGE_MARKER = /\[Page (\d+)\]/g;

export function normalizeStudyText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/-\n(?=[a-z])/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Turns per-page PDF output into one searchable, page-labelled source. */
export function buildPageLabelledText(pages: string[]): string {
  return pages
    .map((page, index) => {
      const clean = normalizeStudyText(page);
      return clean ? `[Page ${index + 1}]\n${clean}` : "";
    })
    .filter(Boolean)
    .join("\n\n");
}

export function pageNumbersIn(text: string): number[] {
  const pages = new Set<number>();
  for (const match of text.matchAll(PAGE_MARKER)) {
    pages.add(Number(match[1]));
  }
  return [...pages].sort((a, b) => a - b);
}

export function stripPageMarkers(text: string): string {
  return text.replace(PAGE_MARKER, " ");
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9%.-]+/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/^[.-]+|[.-]+$/g, ""))
    .filter((word) => word.length >= 4 && !STOPWORDS.has(word) && !/^\d+$/.test(word));
}

export function keywordFrequency(text: string): Map<string, number> {
  const frequency = new Map<string, number>();
  for (const word of tokenize(text)) {
    frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  return frequency;
}

export function topKeywords(text: string, limit = 12): string[] {
  return [...keywordFrequency(text).entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word]) => word);
}

export interface RankedSentence {
  text: string;
  page: number | null;
  score: number;
}

interface PageChunk {
  text: string;
  page: number | null;
}

/**
 * Splits the labelled source into paragraph-sized chunks while keeping the
 * page each chunk came from. Long paragraphs are cut on word boundaries.
 */
export function chunkDocument(text: string, maxChars = 1600): PageChunk[] {
  const chunks: PageChunk[] = [];
  const sections = normalizeStudyText(text).split(/(?=\[Page \d+\])/);

  for (const section of sections) {
    const pageMatch = section.match(/\[Page (\d+)\]/);
    const page = pageMatch ? Number(pageMatch[1]) : null;
    const body = stripPageMarkers(section);
    const paragraphs = body.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);

    for (const paragraph of paragraphs) {
      let remaining = paragraph;
      while (remaining.length > maxChars) {
        let cut = remaining.lastIndexOf(" ", maxChars);
        if (cut < maxChars * 0.6) cut = maxChars;
        chunks.push({ text: remaining.slice(0, cut).trim(), page });
        remaining = remaining.slice(cut).trim();
      }
      if (remaining) chunks.push({ text: remaining, page });
    }
  }

  return chunks.filter((chunk) => chunk.text.length >= 60);
}

export function splitSentences(text: string): string[] {
  return stripPageMarkers(text)
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/)
    .map((sentence) => sentence.replace(/\s+/g, " ").trim())
    .filter((sentence) => sentence.length >= 35 && sentence.length <= 420);
}

function sentencePage(sentence: string, text: string): number | null {
  const index = text.indexOf(sentence.slice(0, 40));
  if (index < 0) return null;
  const pageMatches = [...text.slice(0, index).matchAll(PAGE_MARKER)];
  return pageMatches.length ? Number(pageMatches[pageMatches.length - 1][1]) : null;
}

export function rankSentences(text: string, focus = "", limit = 12): RankedSentence[] {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return [];
  const frequency = keywordFrequency(text);
  const focusWords = new Set(tokenize(focus));

  return sentences
    .map((sentence) => {
      const words = [...new Set(tokenize(sentence))];
      const weight = words.reduce((total, word) => {
        const base = Math.log2((frequency.get(word) ?? 0) + 1);
        return total + base + (focusWords.has(word) ? 2.5 : 0);
      }, 0);
      return {
        text: sentence,
        page: sentencePage(sentence, text),
        score: weight / Math.sqrt(Math.max(6, words.length)),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function shortHeading(text: string): string {
  const words = text.replace(/[.!?]+$/, "").split(/\s+/).slice(0, 7);
  return words.join(" ").replace(/[,:;]$/, "");
}

/**
 * Selects the most relevant chunks from one or more documents. Small sources
 * are sent whole; large textbooks are reduced so the model request stays fast
 * and affordable while still covering the user's focus.
 */
export function buildSourceExcerpt(
  documents: StudyDocumentRecord[],
  focus: string,
  maxChars: number
): { text: string; pages: number[] } {
  const allChunks: Array<PageChunk & { score: number; index: number }> = [];
  let index = 0;

  for (const document of documents) {
    const documentChunks = chunkDocument(document.extracted_text);
    for (const chunk of documentChunks) {
      allChunks.push({ ...chunk, score: 0, index: index++ });
    }
  }

  if (allChunks.length === 0) {
    return { text: "", pages: [] };
  }

  const source = allChunks.map((chunk) => chunk.text).join("\n\n");
  const frequency = keywordFrequency(source);
  const focusWords = new Set(tokenize(focus));

  for (const chunk of allChunks) {
    const words = [...new Set(tokenize(chunk.text))];
    chunk.score = words.reduce((total, word) => {
      const base = Math.log2((frequency.get(word) ?? 0) + 1);
      return total + base + (focusWords.has(word) ? 3 : 0);
    }, 0) / Math.sqrt(Math.max(10, words.length));
  }

  const chosen = new Set<number>();
  let used = 0;

  // Always ground the answer in the opening pages, then fill with the most
  // relevant chunks for the requested focus.
  for (const chunk of allChunks.slice(0, 2)) {
    if (used + chunk.text.length > maxChars) break;
    chosen.add(chunk.index);
    used += chunk.text.length + 2;
  }

  for (const chunk of [...allChunks].sort((a, b) => b.score - a.score)) {
    if (used + chunk.text.length > maxChars) continue;
    chosen.add(chunk.index);
    used += chunk.text.length + 2;
    if (used >= maxChars * 0.9) break;
  }

  const selected = allChunks
    .filter((chunk) => chosen.has(chunk.index))
    .sort((a, b) => a.index - b.index);

  const pages = [...new Set(selected.map((chunk) => chunk.page).filter((page): page is number => page !== null))]
    .sort((a, b) => a - b);

  return {
    text: selected.map((chunk) => chunk.text).join("\n\n"),
    pages,
  };
}

export function truncateAtWord(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const cut = text.lastIndexOf(" ", maxChars);
  return `${text.slice(0, cut > 0 ? cut : maxChars).trim()}…`;
}
