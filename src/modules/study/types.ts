export type StudyMode = "summary" | "explain" | "flashcards" | "quiz" | "exam";

export type StudyDifficulty = "easy" | "medium" | "hard";

/** Stored document row, including the extracted source text. */
export interface StudyDocumentRecord {
  id: string;
  user_id: string;
  title: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  page_count: number;
  text_length: number;
  storage_path: string | null;
  extracted_text: string;
  status: "ready" | "failed";
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

/** Safe shape returned to the browser (never includes the full extracted text). */
export interface StudyDocumentSummary {
  id: string;
  title: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  page_count: number;
  status: "ready" | "failed";
  error_message: string | null;
  text_length: number;
  created_at: string;
  updated_at: string;
}

export interface StudyFlashcard {
  front: string;
  back: string;
}

export interface StudyQuestion {
  id: string;
  type: "mcq" | "short";
  question: string;
  options: string[];
  answer_index: number | null;
  answer: string;
  explanation: string;
  difficulty: StudyDifficulty;
}

export interface StudySection {
  heading: string;
  body: string;
}

export interface StudyResult {
  mode: StudyMode;
  title: string;
  overview: string;
  key_points: string[];
  sections: StudySection[];
  flashcards: StudyFlashcard[];
  questions: StudyQuestion[];
  source_pages: number[];
  provider: "gemini" | "local";
  notice: string | null;
}

export interface StudyGenerationInput {
  document_ids: string[];
  mode: StudyMode;
  question_count: number;
  difficulty: StudyDifficulty;
  instructions: string;
}
