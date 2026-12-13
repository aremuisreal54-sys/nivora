import { createSupabaseServerClient } from "@/lib/supabase/server";
import { log } from "@/lib/logger";
import { demoStudyDocuments } from "@/lib/demo-data";
import { generateStudyResultWithGemini } from "./ai";
import { generateLocalStudyResult } from "./local-generator";
import {
  MAX_PDF_BYTES,
  PdfExtractionError,
  extractPdfSource,
} from "./pdf";
import type { GenerateStudyInput } from "./schema";
import type {
  StudyDocumentRecord,
  StudyDocumentSummary,
  StudyResult,
} from "./types";

const STORAGE_BUCKET = "nivora-attachments";

export class StudyInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StudyInputError";
  }
}

export class StudyNotFoundError extends Error {
  constructor(message = "Study document not found.") {
    super(message);
    this.name = "StudyNotFoundError";
  }
}

export class StudySetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StudySetupError";
  }
}

function toSummary(document: StudyDocumentRecord): StudyDocumentSummary {
  return {
    id: document.id,
    title: document.title,
    file_name: document.file_name,
    mime_type: document.mime_type,
    size_bytes: document.size_bytes,
    page_count: document.page_count,
    status: document.status,
    error_message: document.error_message,
    text_length: document.text_length,
    created_at: document.created_at,
    updated_at: document.updated_at,
  };
}

function cleanTitle(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, 200);
}

function titleFromFileName(fileName: string): string {
  return cleanTitle(fileName.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ")) || "Untitled PDF";
}

function safeFileName(fileName: string): string {
  const base = fileName.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+/, "");
  const withExtension = base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`;
  return withExtension.slice(-140);
}

export async function listStudyDocuments(
  userId: string
): Promise<StudyDocumentSummary[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return demoStudyDocuments
      .filter((document) => document.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(toSummary);
  }

  const { data, error } = await supabase
    .from("study_documents")
    .select(
      "id, title, file_name, mime_type, size_bytes, page_count, text_length, status, error_message, created_at, updated_at"
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    if (error.code === "42P01") {
      throw new StudySetupError(
        "The study library table is missing. Run supabase/migrations/0003_study_library.sql, then try again."
      );
    }
    throw new Error(error.message);
  }

  return (data ?? []) as StudyDocumentSummary[];
}

export async function getStudyDocuments(
  userId: string,
  ids: string[]
): Promise<StudyDocumentRecord[]> {
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length === 0) return [];

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return demoStudyDocuments.filter(
      (document) => document.user_id === userId && uniqueIds.includes(document.id)
    );
  }

  const { data, error } = await supabase
    .from("study_documents")
    .select("*")
    .eq("user_id", userId)
    .in("id", uniqueIds);
  if (error) {
    if (error.code === "42P01") {
      throw new StudySetupError(
        "The study library table is missing. Run supabase/migrations/0003_study_library.sql, then try again."
      );
    }
    throw new Error(error.message);
  }
  return (data ?? []) as StudyDocumentRecord[];
}

export async function createStudyDocument(
  userId: string,
  file: File,
  requestedTitle?: string
): Promise<StudyDocumentSummary> {
  if (file.size <= 0) {
    throw new StudyInputError("The selected PDF is empty.");
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new StudyInputError(
      `PDFs must be 20 MB or smaller. This file is ${(file.size / 1024 / 1024).toFixed(1)} MB.`
    );
  }
  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    throw new StudyInputError("Only PDF files can be added to the study library.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  let extracted;
  try {
    extracted = await extractPdfSource(bytes);
  } catch (error) {
    if (error instanceof PdfExtractionError) throw new StudyInputError(error.message);
    throw error;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const title = cleanTitle(requestedTitle ?? "") || titleFromFileName(file.name);

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const document: StudyDocumentRecord = {
      id,
      user_id: userId,
      title,
      file_name: file.name,
      mime_type: "application/pdf",
      size_bytes: file.size,
      page_count: extracted.pageCount,
      text_length: extracted.text.length,
      storage_path: null,
      extracted_text: extracted.text,
      status: "ready",
      error_message: null,
      created_at: now,
      updated_at: now,
    };
    demoStudyDocuments.unshift(document);
    return toSummary(document);
  }

  const storagePath = `${userId}/study/${id}/${safeFileName(file.name)}`;
  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, bytes, {
      contentType: "application/pdf",
      upsert: false,
    });

  if (uploadError) {
    log("error", "study.storage_upload_failed", {
      code: uploadError.name,
    });
    throw new StudySetupError(
      "Could not store the PDF in Supabase Storage. Confirm the nivora-attachments bucket exists (run migration 0002), then try again."
    );
  }

  const { data, error } = await supabase
    .from("study_documents")
    .insert({
      id,
      user_id: userId,
      title,
      file_name: file.name,
      mime_type: "application/pdf",
      size_bytes: file.size,
      page_count: extracted.pageCount,
      text_length: extracted.text.length,
      storage_path: storagePath,
      extracted_text: extracted.text,
      status: "ready",
      error_message: null,
    })
    .select(
      "id, title, file_name, mime_type, size_bytes, page_count, text_length, status, error_message, created_at, updated_at"
    )
    .single();

  if (error) {
    await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
    if (error.code === "42P01") {
      throw new StudySetupError(
        "The study library table is missing. Run supabase/migrations/0003_study_library.sql, then try again."
      );
    }
    throw new Error(error.message);
  }

  return data as StudyDocumentSummary;
}

export async function deleteStudyDocument(
  userId: string,
  documentId: string
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const index = demoStudyDocuments.findIndex(
      (document) => document.id === documentId && document.user_id === userId
    );
    if (index < 0) return false;
    demoStudyDocuments.splice(index, 1);
    return true;
  }

  const { data: document } = await supabase
    .from("study_documents")
    .select("id, storage_path")
    .eq("id", documentId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!document) return false;

  if (document.storage_path) {
    await supabase.storage.from(STORAGE_BUCKET).remove([document.storage_path]);
  }

  const { error } = await supabase
    .from("study_documents")
    .delete()
    .eq("id", documentId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return true;
}

function hasUsableResult(result: StudyResult): boolean {
  if (!result.overview.trim()) return false;
  if (result.mode === "flashcards") return result.flashcards.length > 0;
  if (result.mode === "quiz" || result.mode === "exam") {
    return result.questions.length > 0;
  }
  return result.key_points.length > 0 || result.sections.length > 0;
}

export async function generateStudyMaterial(
  userId: string,
  input: GenerateStudyInput
): Promise<StudyResult> {
  const documents = await getStudyDocuments(userId, input.document_ids);
  if (documents.length === 0) {
    throw new StudyNotFoundError(
      "Select at least one study document before asking NOVA to generate material."
    );
  }

  const usableDocuments = documents.filter(
    (document) => document.extracted_text.trim().length > 0
  );
  if (usableDocuments.length === 0) {
    throw new StudyNotFoundError(
      "The selected documents do not have extractable text. Upload a text-based PDF or run OCR first."
    );
  }

  const geminiResult = await generateStudyResultWithGemini(usableDocuments, {
    mode: input.mode,
    question_count: input.question_count,
    difficulty: input.difficulty,
    instructions: input.instructions,
  });
  if (geminiResult && hasUsableResult(geminiResult)) {
    return geminiResult;
  }

  return generateLocalStudyResult(usableDocuments, {
    mode: input.mode,
    question_count: input.question_count,
    difficulty: input.difficulty,
    instructions: input.instructions,
  });
}
