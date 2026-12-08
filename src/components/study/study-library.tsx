"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Layers,
  Lightbulb,
  ListChecks,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type {
  StudyDifficulty,
  StudyDocumentSummary,
  StudyMode,
  StudyResult,
} from "@/modules/study/types";

const MODES: { value: StudyMode; label: string; hint: string }[] = [
  { value: "summary", label: "Summary", hint: "Condense the source into key points." },
  { value: "explain", label: "Explain", hint: "Plain-language explanations with sections." },
  { value: "flashcards", label: "Flashcards", hint: "Active-recall cards you can flip." },
  { value: "quiz", label: "Practice quiz", hint: "Multiple-choice recall with answers." },
  { value: "exam", label: "Exam practice", hint: "Mixed MCQ and written exam questions." },
];

const DIFFICULTIES: { value: StudyDifficulty; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

const COUNTS = [5, 8, 10, 12, 15, 20];

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function modeLabel(mode: StudyMode): string {
  return MODES.find((option) => option.value === mode)?.label ?? mode;
}

interface ResultPanelProps {
  result: StudyResult;
  flashcardReveal: Record<number, boolean>;
  toggleFlashcard: (index: number) => void;
  mcqAnswers: Record<string, number>;
  selectMcq: (questionId: string, optionIndex: number) => void;
  shortReveal: Record<string, boolean>;
  toggleShort: (questionId: string) => void;
  onReset: () => void;
}

function StudyResultPanel({
  result,
  flashcardReveal,
  toggleFlashcard,
  mcqAnswers,
  selectMcq,
  shortReveal,
  toggleShort,
  onReset,
}: ResultPanelProps) {
  return (
    <Card className="nv-page-enter space-y-4 border-indigo-500/20">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-indigo-500/30 text-indigo-300">
              {modeLabel(result.mode)}
            </Badge>
            <Badge>{result.provider === "gemini" ? "NOVA AI" : "Local study mode"}</Badge>
            {result.source_pages.length > 0 && (
              <span className="text-[11px] text-zinc-500">
                Source pages {result.source_pages.join(", ")}
              </span>
            )}
          </div>
          <h2 className="mt-2 text-base font-semibold text-zinc-100">{result.title}</h2>
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={onReset}>
          <X className="h-3.5 w-3.5" /> Clear
        </Button>
      </div>

      {result.notice && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
          {result.notice}
        </p>
      )}

      {result.overview && (
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
          {result.overview}
        </p>
      )}

      {result.key_points.length > 0 && (
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-400">
            <Lightbulb className="h-3.5 w-3.5" /> Key points
          </h3>
          <ul className="mt-2 space-y-1.5">
            {result.key_points.map((point, index) => (
              <li key={index} className="flex gap-2 text-xs leading-relaxed text-zinc-300">
                <span className="text-indigo-400">•</span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.sections.length > 0 && (
        <div className="nv-stagger-children space-y-3">
          {result.sections.map((section, index) => (
            <div
              key={index}
              className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 transition-colors duration-300 hover:border-indigo-500/30"
            >
              <h3 className="text-xs font-semibold text-zinc-100">{section.heading}</h3>
              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-zinc-400">
                {section.body}
              </p>
            </div>
          ))}
        </div>
      )}

      {result.flashcards.length > 0 && (
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-400">
            <Layers className="h-3.5 w-3.5" /> Flashcards
          </h3>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {result.flashcards.map((card, index) => {
              const revealed = Boolean(flashcardReveal[index]);
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => toggleFlashcard(index)}
                  className="nv-hover-lift rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 text-left hover:border-indigo-500/40"
                >
                  <p className="text-xs font-medium text-zinc-100">
                    {index + 1}. {card.front}
                  </p>
                  <p
                    className={`mt-2 text-xs leading-relaxed transition-colors ${
                      revealed ? "text-emerald-300" : "text-zinc-500"
                    }`}
                  >
                    {revealed ? card.back : "Tap to reveal answer"}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {result.questions.length > 0 && (
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-400">
            <ListChecks className="h-3.5 w-3.5" /> Questions
          </h3>
          <div className="mt-2 space-y-3">
            {result.questions.map((question, index) => {
              if (question.type === "short") {
                const revealed = Boolean(shortReveal[question.id]);
                return (
                  <div
                    key={question.id}
                    className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3"
                  >
                    <p className="text-xs font-medium text-zinc-100">
                      {index + 1}. {question.question}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <Badge>{question.difficulty}</Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        type="button"
                        onClick={() => toggleShort(question.id)}
                      >
                        {revealed ? "Hide model answer" : "Show model answer"}
                      </Button>
                    </div>
                    {revealed && (
                      <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-emerald-300">
                        {question.answer}
                      </p>
                    )}
                  </div>
                );
              }

              const selected = mcqAnswers[question.id];
              return (
                <div
                  key={question.id}
                  className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3"
                >
                  <p className="text-xs font-medium text-zinc-100">
                    {index + 1}. {question.question}
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {question.options.map((option, optionIndex) => {
                      const isSelected = selected === optionIndex;
                      const isCorrect = question.answer_index === optionIndex;
                      const answered = selected !== undefined;
                      const tone = answered
                        ? isCorrect
                          ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-200"
                          : isSelected
                            ? "border-rose-500/50 bg-rose-500/10 text-rose-200"
                            : "border-zinc-800 text-zinc-400"
                        : "border-zinc-800 text-zinc-300 hover:border-zinc-600";
                      return (
                        <button
                          key={optionIndex}
                          type="button"
                          onClick={() => selectMcq(question.id, optionIndex)}
                          className={`flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${tone}`}
                        >
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-current text-[9px]">
                            {String.fromCharCode(65 + optionIndex)}
                          </span>
                          <span>{option}</span>
                          {answered && isCorrect && (
                            <Check className="ml-auto h-3.5 w-3.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {selected !== undefined && (
                    <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
                      {selected === question.answer_index
                        ? "Correct. "
                        : `Answer: ${question.answer}. `}
                      {question.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}

export function StudyLibrary() {
  const [documents, setDocuments] = useState<StudyDocumentSummary[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mode, setMode] = useState<StudyMode>("summary");
  const [difficulty, setDifficulty] = useState<StudyDifficulty>("medium");
  const [questionCount, setQuestionCount] = useState(8);
  const [instructions, setInstructions] = useState("");
  const [uploadTitle, setUploadTitle] = useState("");
  const [result, setResult] = useState<StudyResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [flashcardReveal, setFlashcardReveal] = useState<Record<number, boolean>>({});
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [shortReveal, setShortReveal] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadDocuments = useCallback(async () => {
    const res = await fetch("/api/v1/study/documents");
    const json = await res.json();
    if (json.ok) {
      setDocuments(json.data.documents);
      setSelectedIds((current) =>
        current.filter((id) =>
          json.data.documents.some((doc: StudyDocumentSummary) => doc.id === id)
        )
      );
    } else {
      setError(json.error?.message ?? "Could not load your study library.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  function resetResult() {
    setResult(null);
    setFlashcardReveal({});
    setMcqAnswers({});
    setShortReveal({});
  }

  async function uploadFile(file: File) {
    setError("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      if (uploadTitle.trim()) form.append("title", uploadTitle.trim());
      const res = await fetch("/api/v1/study/documents", {
        method: "POST",
        body: form,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "Could not add that PDF.");
        return;
      }
      setUploadTitle("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setSelectedIds((current) => [...current, json.data.document.id]);
      resetResult();
      await loadDocuments();
    } finally {
      setUploading(false);
    }
  }

  async function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) await uploadFile(file);
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await uploadFile(file);
  }

  async function removeDocument(doc: StudyDocumentSummary) {
    if (!window.confirm(`Remove “${doc.title}” from your study library?`)) return;
    setError("");
    const res = await fetch(`/api/v1/study/documents/${doc.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setError(json.error?.message ?? "Could not remove that document.");
      return;
    }
    setSelectedIds((current) => current.filter((id) => id !== doc.id));
    resetResult();
    await loadDocuments();
  }

  function toggleSelected(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id]
    );
  }

  async function generate() {
    if (selectedIds.length === 0) {
      setError("Select at least one document first.");
      return;
    }
    setError("");
    setGenerating(true);
    resetResult();
    try {
      const res = await fetch("/api/v1/study/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_ids: selectedIds,
          mode,
          question_count: questionCount,
          difficulty,
          instructions,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "NOVA could not generate study material.");
        return;
      }
      setResult(json.data.result);
    } finally {
      setGenerating(false);
    }
  }

  function toggleFlashcard(index: number) {
    setFlashcardReveal((current) => ({ ...current, [index]: !current[index] }));
  }

  function selectMcq(questionId: string, optionIndex: number) {
    setMcqAnswers((current) => ({ ...current, [questionId]: optionIndex }));
  }

  function toggleShort(questionId: string) {
    setShortReveal((current) => ({
      ...current,
      [questionId]: !current[questionId],
    }));
  }

  const needsCount = mode === "flashcards" || mode === "quiz" || mode === "exam";

  return (
    <div className="space-y-6">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Study Library</h2>
            <p className="text-xs text-zinc-400">
              Upload PDF notes or a textbook, then let NOVA explain, summarise,
              quiz, or build flashcards from it.
            </p>
          </div>
          <Badge className="border-indigo-500/30 text-indigo-300">
            PDF · max 20 MB
          </Badge>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`rounded-lg border border-dashed p-4 transition-all duration-300 ${
            dragActive
              ? "scale-[1.01] border-indigo-500 bg-indigo-500/10 shadow-lg shadow-indigo-950/30"
              : "border-zinc-700 bg-zinc-900/40"
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="study-title"
                className="text-[11px] uppercase tracking-wide text-zinc-500"
              >
                Optional title
              </label>
              <input
                id="study-title"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="e.g. BME 303 — Lecture 4 notes"
                className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={handleFileInput}
            />
            <Button
              type="button"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {uploading ? "Extracting…" : "Choose PDF"}
            </Button>
          </div>
          <p className="mt-2 text-[11px] text-zinc-500">
            Drag a PDF here or choose a file. Text-based PDFs work best; scanned
            images need OCR first.
          </p>
        </div>
      </Card>

      {error && <p className="text-xs text-rose-400">{error}</p>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">Your documents</h2>
            <span className="text-[11px] text-zinc-500">
              {selectedIds.length} selected
            </span>
          </div>
          {loading ? (
            <p className="py-6 text-center text-xs text-zinc-500">Loading library…</p>
          ) : documents.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">
              No PDFs yet. Upload one to begin.
            </p>
          ) : (
            <ul className="space-y-2">
              {documents.map((doc) => {
                const selected = selectedIds.includes(doc.id);
                return (
                  <li
                    key={doc.id}
                    className={`rounded-lg border p-2.5 transition-all duration-200 hover:-translate-y-px hover:border-indigo-500/40 ${
                      selected
                        ? "border-indigo-500/60 bg-indigo-500/5"
                        : "border-zinc-800 bg-zinc-900/40"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSelected(doc.id)}
                        aria-label={`Select ${doc.title}`}
                        className="mt-1 h-4 w-4 rounded border-zinc-600 bg-zinc-900 accent-indigo-500"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-zinc-100">
                          {doc.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                          {doc.page_count} page{doc.page_count === 1 ? "" : "s"} ·{" "}
                          {formatBytes(doc.size_bytes)} ·{" "}
                          {Math.max(1, Math.round(doc.text_length / 1000))}k chars
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeDocument(doc)}
                        aria-label={`Delete ${doc.title}`}
                        className="rounded p-1 text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="space-y-3">
          <h2 className="text-sm font-semibold text-zinc-100">Ask NOVA Study</h2>
          <div className="flex flex-wrap gap-1.5">
            {MODES.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setMode(option.value)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-all duration-200 ${
                  mode === option.value
                    ? "border-indigo-500 bg-indigo-500/15 text-indigo-200 shadow-sm shadow-indigo-950/40"
                    : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:-translate-y-px hover:text-zinc-200"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-zinc-500">
            {MODES.find((option) => option.value === mode)?.hint}
          </p>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="study-difficulty"
                className="text-[11px] uppercase tracking-wide text-zinc-500"
              >
                Difficulty
              </label>
              <select
                id="study-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as StudyDifficulty)}
                className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-200"
              >
                {DIFFICULTIES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            {needsCount && (
              <div>
                <label
                  htmlFor="study-count"
                  className="text-[11px] uppercase tracking-wide text-zinc-500"
                >
                  Questions / cards
                </label>
                <select
                  id="study-count"
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-200"
                >
                  {COUNTS.map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="study-focus"
              className="text-[11px] uppercase tracking-wide text-zinc-500"
            >
              Focus (optional)
            </label>
            <input
              id="study-focus"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g. Focus on exam formulas and definitions"
              className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <Button
            type="button"
            onClick={generate}
            disabled={generating || selectedIds.length === 0}
            className="w-full"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {generating ? "NOVA is studying…" : "Generate study material"}
          </Button>
          {selectedIds.length === 0 && (
            <p className="text-[11px] text-zinc-500">
              Select one or more documents to enable generation.
            </p>
          )}
        </Card>
      </div>

      {result && (
        <StudyResultPanel
          result={result}
          flashcardReveal={flashcardReveal}
          toggleFlashcard={toggleFlashcard}
          mcqAnswers={mcqAnswers}
          selectMcq={selectMcq}
          shortReveal={shortReveal}
          toggleShort={toggleShort}
          onReset={resetResult}
        />
      )}
    </div>
  );
}
