import { extractText, getDocumentProxy } from "unpdf";
import { buildPageLabelledText } from "./text";

export const MAX_PDF_BYTES = 20 * 1024 * 1024;
const MAX_STORED_CHARACTERS = 2_500_000;

export class PdfExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfExtractionError";
  }
}

export interface ExtractedPdf {
  text: string;
  pageCount: number;
}

/**
 * Extracts selectable text from a PDF in Node. Scanned/image-only PDFs are
 * rejected with a clear message instead of producing an empty study document.
 */
export async function extractPdfSource(
  bytes: Uint8Array
): Promise<ExtractedPdf> {
  if (bytes.byteLength === 0) {
    throw new PdfExtractionError("The uploaded file is empty.");
  }

  let pageText: string[];
  let totalPages: number;

  try {
    const pdf = await getDocumentProxy(bytes);
    const extracted = await extractText(pdf, { mergePages: false });
    totalPages = extracted.totalPages;
    pageText = Array.isArray(extracted.text) ? extracted.text : [extracted.text];
  } catch {
    throw new PdfExtractionError(
      "Could not read this PDF. It may be password-protected, corrupted, or in an unsupported format."
    );
  }

  const labelled = buildPageLabelledText(pageText);
  const plain = labelled.replace(/\[Page \d+\]/g, "").trim();

  if (plain.length < 40) {
    throw new PdfExtractionError(
      "No selectable text was found in this PDF. Scanned documents need OCR before they can be used for study."
    );
  }

  return {
    text:
      labelled.length > MAX_STORED_CHARACTERS
        ? labelled.slice(0, MAX_STORED_CHARACTERS)
        : labelled,
    pageCount: totalPages,
  };
}
